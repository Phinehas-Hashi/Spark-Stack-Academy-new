-- Founder-owned operational maintenance scheduler and in-app notification outbox.
create table if not exists public.maintenance_windows (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(title) between 5 and 120),
 description text not null default '' check(char_length(description)<=2000),
 scope text not null check(scope in ('platform','portals','services')),
 target_portals text[] not null default '{}',
 target_services text[] not null default '{}',
 mode text not null default 'maintenance' check(mode in ('maintenance','read_only','limited')),
 status text not null default 'scheduled' check(status in ('scheduled','active','completed','cancelled')),
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 notify_roles text[] not null default '{}',
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 activated_at timestamptz,
 completed_at timestamptz,
 check(ends_at>starts_at),
 check(scope<>'portals' or cardinality(target_portals)>0),
 check(scope<>'services' or cardinality(target_services)>0),
 check(cardinality(notify_roles)>0)
);
create table if not exists public.maintenance_notification_jobs (
 id uuid primary key default gen_random_uuid(),
 maintenance_id uuid not null references public.maintenance_windows(id) on delete cascade,
 event_key text not null check(event_key in ('scheduled','reminder_24h','reminder_1h','started','completed','cancelled','completed_early')),
 scheduled_for timestamptz not null,
 audience_roles text[] not null,
 status text not null default 'pending' check(status in ('pending','processing','sent','failed','cancelled')),
 attempts integer not null default 0,
 last_error text,
 created_at timestamptz not null default now(),
 processed_at timestamptz,
 unique(maintenance_id,event_key)
);
alter table public.notifications add column if not exists dedupe_key text;
create unique index if not exists notifications_dedupe_key_unique on public.notifications(dedupe_key) where dedupe_key is not null;
create index if not exists maintenance_windows_status_start_idx on public.maintenance_windows(status,starts_at);
create index if not exists maintenance_jobs_due_idx on public.maintenance_notification_jobs(status,scheduled_for);
alter table public.maintenance_windows enable row level security;
alter table public.maintenance_notification_jobs enable row level security;
grant all on public.maintenance_windows to service_role;
grant all on public.maintenance_notification_jobs to service_role;
grant all on public.notifications to service_role;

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
  on conflict(dedupe_key) do nothing;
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
create extension if not exists pg_cron;
do $$
begin
 if exists(select 1 from cron.job where jobname='control-tower-maintenance-dispatch') then
  perform cron.unschedule(jobid) from cron.job where jobname='control-tower-maintenance-dispatch';
 end if;
 perform cron.schedule('control-tower-maintenance-dispatch','* * * * *','select public.process_control_tower_jobs();');
end
$$;
