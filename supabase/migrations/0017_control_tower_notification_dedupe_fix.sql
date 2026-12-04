-- Correct notification deduplication conflict handling for nullable dedupe keys.
create or replace function public.process_control_tower_jobs()
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 job record;
 event_row public.maintenance_windows%rowtype;
 inserted_count integer:=0;
 inserted_for_job integer:=0;
 jobs_processed integer:=0;
 activated integer:=0;
 completed integer:=0;
 notice_title text;
 notice_body text;
begin
 update public.maintenance_windows set status='active',activated_at=now(),updated_at=now() where status='scheduled' and starts_at<=now();
 get diagnostics activated=row_count;
 update public.maintenance_windows set status='completed',completed_at=now(),updated_at=now() where status='active' and ends_at<=now();
 get diagnostics completed=row_count;
 for job in
  select j.id,j.maintenance_id,j.event_key,j.audience_roles from public.maintenance_notification_jobs j
  where j.status='pending' and j.scheduled_for<=now() order by j.scheduled_for for update skip locked limit 100
 loop
  update public.maintenance_notification_jobs set status='processing',attempts=attempts+1 where id=job.id;
  select * into event_row from public.maintenance_windows where id=job.maintenance_id;
  notice_title:=case job.event_key
   when 'scheduled' then 'Scheduled maintenance: '||event_row.title
   when 'reminder_24h' then 'Maintenance reminder: '||event_row.title
   when 'reminder_1h' then 'Maintenance begins in one hour: '||event_row.title
   when 'started' then 'Maintenance has started: '||event_row.title
   when 'completed' then 'Service restored: '||event_row.title
   when 'cancelled' then 'Maintenance cancelled: '||event_row.title
   when 'completed_early' then 'Maintenance completed early: '||event_row.title
   else 'Academy maintenance update' end;
  notice_body:=case job.event_key
   when 'scheduled' then 'A maintenance window has been scheduled. Start: '||to_char(event_row.starts_at at time zone 'Africa/Nairobi','DD Mon YYYY HH24:MI')||' EAT. End: '||to_char(event_row.ends_at at time zone 'Africa/Nairobi','DD Mon YYYY HH24:MI')||' EAT. '||event_row.description
   when 'reminder_24h' then 'Scheduled maintenance begins in approximately 24 hours. '||event_row.description
   when 'reminder_1h' then 'Scheduled maintenance begins in approximately one hour. '||event_row.description
   when 'started' then 'The affected Academy services are now in the scheduled maintenance window. '||event_row.description
   when 'completed' then 'The scheduled maintenance window has ended. Services are marked as restored. '||event_row.description
   when 'cancelled' then 'The scheduled maintenance has been cancelled. No service interruption should occur from this event.'
   when 'completed_early' then 'The maintenance event was marked complete before its scheduled end. '||event_row.description
   else event_row.description end;
  insert into public.notifications(recipient_id,notification_type,title,body,action_url,metadata,dedupe_key)
  select p.id,'maintenance',notice_title,notice_body,'/notifications',
   jsonb_build_object('maintenance_id',event_row.id,'event_key',job.event_key,'scope',event_row.scope,'target_portals',event_row.target_portals,'target_services',event_row.target_services,'mode',event_row.mode,'starts_at',event_row.starts_at,'ends_at',event_row.ends_at),
   event_row.id::text||':'||job.event_key||':'||p.id::text
  from public.profiles p where p.account_status='active' and p.role::text=any(job.audience_roles)
  on conflict do nothing;
  get diagnostics inserted_for_job=row_count;
  inserted_count:=inserted_count+inserted_for_job;
  update public.maintenance_notification_jobs set status='sent',processed_at=now(),last_error=null where id=job.id;
  jobs_processed:=jobs_processed+1;
 end loop;
 return jsonb_build_object('jobs_processed',jobs_processed,'notifications_inserted',inserted_count,'maintenance_activated',activated,'maintenance_completed',completed);
end;
$$;
revoke all on function public.process_control_tower_jobs() from public,anon,authenticated;
grant execute on function public.process_control_tower_jobs() to service_role;
