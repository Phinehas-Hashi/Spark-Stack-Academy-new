create or replace function public.apply_commercial_revenue_stream_action(
  p_stream_key text,
  p_action text,
  p_actor uuid,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.commercial_revenue_streams%rowtype;
  v_next_status text;
  v_enabled boolean := false;
  v_approved_by uuid;
  v_approved_at timestamptz;
  v_event_type text;
  v_note text := pg_catalog.left(pg_catalog.btrim(coalesce(p_note, '')), 500);
  v_updated public.commercial_revenue_streams%rowtype;
begin
  if p_action not in ('approve', 'activate', 'pause', 'reopen') then
    return pg_catalog.jsonb_build_object('status', 'invalid_action');
  end if;

  select * into v_current
  from public.commercial_revenue_streams
  where stream_key = p_stream_key
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'not_found');
  end if;

  v_next_status := v_current.status;
  v_approved_by := v_current.approved_by;
  v_approved_at := v_current.approved_at;

  if p_action = 'approve' then
    if v_current.status = 'active' then
      return pg_catalog.jsonb_build_object('status', 'conflict', 'message', 'Pause the stream before changing its approval.');
    end if;
    v_next_status := 'approved';
    v_approved_by := p_actor;
    v_approved_at := pg_catalog.now();
    v_event_type := 'approved';
  elsif p_action = 'activate' then
    if v_current.approved_by is null or v_current.approved_at is null
       or v_current.status not in ('approved', 'paused') then
      return pg_catalog.jsonb_build_object('status', 'conflict', 'message', 'Approve this revenue stream before activation.');
    end if;
    v_next_status := 'active';
    v_enabled := true;
    v_event_type := 'activated';
  elsif p_action = 'pause' then
    if v_current.status <> 'active' then
      return pg_catalog.jsonb_build_object('status', 'conflict', 'message', 'Only an active revenue stream can be paused.');
    end if;
    v_next_status := 'paused';
    v_event_type := 'paused';
  else
    if v_current.status = 'active' then
      return pg_catalog.jsonb_build_object('status', 'conflict', 'message', 'Pause the stream before reopening it.');
    end if;
    v_next_status := 'proposed';
    v_approved_by := null;
    v_approved_at := null;
    v_event_type := 'reopened';
  end if;

  update public.commercial_revenue_streams
  set status = v_next_status,
      enabled = v_enabled,
      approved_by = v_approved_by,
      approved_at = v_approved_at,
      approval_note = nullif(v_note, ''),
      updated_at = pg_catalog.now()
  where stream_key = p_stream_key
  returning * into v_updated;

  insert into public.commercial_approval_events(
    stream_key, actor_profile_id, event_type, previous_status, new_status, note
  ) values (
    p_stream_key, p_actor, v_event_type, v_current.status, v_next_status, v_note
  );

  insert into public.audit_logs(
    actor_profile_id, action, resource_type, resource_id, metadata
  ) values (
    p_actor,
    'commercial_revenue_stream_' || v_event_type,
    'commercial_revenue_stream',
    p_stream_key,
    pg_catalog.jsonb_build_object(
      'previous_status', v_current.status,
      'new_status', v_next_status,
      'enabled', v_enabled,
      'note', v_note
    )
  );

  return pg_catalog.jsonb_build_object('status', 'updated', 'stream', pg_catalog.to_jsonb(v_updated));
end;
$$;

revoke all on function public.apply_commercial_revenue_stream_action(text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.apply_commercial_revenue_stream_action(text, text, uuid, text) to service_role;
