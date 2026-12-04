create or replace function private.apply_institution_review(
  p_institution_id uuid,
  p_action text,
  p_reason text,
  p_actor_profile_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.institutions%rowtype;
  v_from text;
  v_to text;
  v_now timestamptz := pg_catalog.now();
  v_body text;
  v_title text;
begin
  if p_action not in ('review', 'approve', 'reject', 'request_info') then
    return pg_catalog.jsonb_build_object('status', 'invalid_action');
  end if;

  if p_action in ('reject', 'request_info')
     and pg_catalog.length(pg_catalog.trim(coalesce(p_reason, ''))) < 5 then
    return pg_catalog.jsonb_build_object('status', 'reason_required');
  end if;

  select * into v_item
  from public.institutions
  where id = p_institution_id
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'not_found');
  end if;

  v_from := v_item.application_status;
  v_to := case
    when p_action = 'review' and v_from = 'pending' then 'under_review'
    when p_action = 'approve' and v_from = 'under_review' then 'approved'
    when p_action = 'reject' and v_from = 'under_review' then 'rejected'
    when p_action = 'request_info' and v_from = 'under_review' then 'more_information_required'
    else null
  end;

  if v_to is null then
    return pg_catalog.jsonb_build_object('status', 'invalid_transition', 'current_status', v_from);
  end if;

  update public.institutions
  set application_status = v_to,
      requested_information = case when p_action = 'request_info' then pg_catalog.trim(p_reason)
                                   when p_action = 'approve' then null
                                   else requested_information end,
      more_info_requested_at = case when p_action = 'request_info' then v_now
                                    when p_action = 'approve' then null
                                    else more_info_requested_at end,
      review_notes = case when p_action in ('request_info', 'reject') then pg_catalog.trim(p_reason)
                          else review_notes end,
      billing_status = case
        when v_to = 'approved' and billing_status not in ('current', 'past_due') then 'trial'
        else billing_status
      end,
      trial_started_at = case
        when v_to = 'approved' and trial_started_at is null then v_now
        else trial_started_at
      end,
      trial_ends_at = case
        when v_to = 'approved' and trial_started_at is null then v_now + interval '14 days'
        else trial_ends_at
      end
  where id = p_institution_id;

  if v_to = 'approved' then
    insert into public.institution_members (
      institution_id, profile_id, member_role, status
    ) values (
      v_item.id, v_item.created_by, 'owner', 'active'
    )
    on conflict (institution_id, profile_id)
    do update set member_role = 'owner', status = 'active';
  end if;

  insert into public.audit_logs (
    actor_profile_id, action, resource_type, resource_id, metadata
  ) values (
    p_actor_profile_id, 'institution_' || p_action, 'institution',
    p_institution_id::text,
    pg_catalog.jsonb_build_object('from', v_from, 'to', v_to, 'reason', nullif(pg_catalog.trim(coalesce(p_reason, '')), ''))
  );

  v_body := case
    when v_to = 'approved' then v_item.name || ' has been approved. Your 14-day onboarding trial has started.'
    when v_to = 'rejected' then v_item.name || ' was not approved. Reviewer note: ' || pg_catalog.trim(p_reason)
    when v_to = 'more_information_required' then 'More information is required for ' || v_item.name || ': ' || pg_catalog.trim(p_reason)
    else v_item.name || ' has entered review.'
  end;
  v_title := case
    when v_to = 'more_information_required' then 'Additional information required'
    else 'Institution application updated'
  end;

  insert into public.notifications (
    recipient_id, notification_type, title, body, action_url, metadata
  ) values (
    v_item.created_by, 'institution_review', v_title, v_body, '/institution',
    pg_catalog.jsonb_build_object('institutionId', p_institution_id, 'status', v_to)
  );

  return pg_catalog.jsonb_build_object('status', 'updated', 'from', v_from, 'to', v_to);
end;
$$;

revoke all on function private.apply_institution_review(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function private.apply_institution_review(uuid, text, text, uuid) to service_role;
