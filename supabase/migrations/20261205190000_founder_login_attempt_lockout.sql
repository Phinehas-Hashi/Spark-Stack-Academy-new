create table if not exists public.auth_login_attempt_windows (
  key_hash text primary key check (key_hash ~ '^[a-f0-9]{64}$'),
  attempts integer not null default 0 check (attempts >= 0),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists auth_login_attempt_windows_updated_idx
  on public.auth_login_attempt_windows(updated_at);

alter table public.auth_login_attempt_windows enable row level security;
revoke all on public.auth_login_attempt_windows from public, anon, authenticated;
grant all on public.auth_login_attempt_windows to service_role;

create or replace function public.check_auth_login_lock(p_key_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts integer;
  v_locked_until timestamptz;
  v_now timestamptz := pg_catalog.now();
begin
  if p_key_hash is null or p_key_hash !~ '^[a-f0-9]{64}
    return pg_catalog.jsonb_build_object('allowed', false, 'retry_after_seconds', 0);
  end if;

  select attempts, locked_until
    into v_attempts, v_locked_until
    from public.auth_login_attempt_windows
   where key_hash = p_key_hash;

  if v_locked_until is not null and v_locked_until > v_now then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', pg_catalog.ceil(pg_catalog.date_part('epoch', v_locked_until - v_now))
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'attempts', coalesce(v_attempts, 0));
end;
$$;

create or replace function public.record_auth_login_failure(
  p_key_hash text,
  p_max_attempts integer,
  p_lockout_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.auth_login_attempt_windows%rowtype;
  v_now timestamptz := pg_catalog.now();
  v_attempts integer;
  v_locked_until timestamptz;
begin
  if p_key_hash is null or p_key_hash !~ '^[a-f0-9]{64} or p_max_attempts > 20
     or p_lockout_seconds is null or p_lockout_seconds < 300 or p_lockout_seconds > 14400 then
    return pg_catalog.jsonb_build_object('status', 'invalid_input');
  end if;

  insert into public.auth_login_attempt_windows(key_hash)
  values (p_key_hash)
  on conflict (key_hash) do nothing;

  select *
    into v_row
    from public.auth_login_attempt_windows
   where key_hash = p_key_hash
   for update;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return pg_catalog.jsonb_build_object(
      'status', 'locked',
      'retry_after_seconds', pg_catalog.ceil(pg_catalog.date_part('epoch', v_row.locked_until - v_now))
    );
  end if;

  if v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then
    v_attempts := 0;
  else
    v_attempts := v_row.attempts;
  end if;

  v_attempts := v_attempts + 1;
  v_locked_until := case
    when v_attempts >= p_max_attempts then v_now + pg_catalog.make_interval(secs => p_lockout_seconds)
    else null
  end;

  update public.auth_login_attempt_windows
     set attempts = v_attempts,
         window_started_at = case
           when v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then v_now
           else v_row.window_started_at
         end,
         locked_until = v_locked_until,
         updated_at = v_now
   where key_hash = p_key_hash;

  delete from public.auth_login_attempt_windows
   where key_hash in (
     select key_hash
       from public.auth_login_attempt_windows
      where updated_at < v_now - interval '24 hours'
      order by updated_at
      limit 100
   );

  return pg_catalog.jsonb_build_object(
    'status', case when v_locked_until is null then 'recorded' else 'locked' end,
    'attempts', v_attempts,
    'retry_after_seconds', case when v_locked_until is null then 0 else p_lockout_seconds end
  );
end;
$$;

create or replace function public.clear_auth_login_attempts(p_key_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_key_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  delete from public.auth_login_attempt_windows where key_hash = p_key_hash;
  return true;
end;
$$;

revoke all on function public.check_auth_login_lock(text) from public, anon, authenticated;
revoke all on function public.record_auth_login_failure(text, integer, integer) from public, anon, authenticated;
revoke all on function public.clear_auth_login_attempts(text) from public, anon, authenticated;
grant execute on function public.check_auth_login_lock(text) to service_role;
grant execute on function public.record_auth_login_failure(text, integer, integer) to service_role;
grant execute on function public.clear_auth_login_attempts(text) to service_role;
 then
    return pg_catalog.jsonb_build_object('allowed', false, 'retry_after_seconds', 0);
  end if;

  select attempts, locked_until
    into v_attempts, v_locked_until
    from public.auth_login_attempt_windows
   where key_hash = p_key_hash;

  if v_locked_until is not null and v_locked_until > v_now then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', pg_catalog.ceil(pg_catalog.date_part('epoch', v_locked_until - v_now))
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'attempts', coalesce(v_attempts, 0));
end;
$$;

create or replace function public.record_auth_login_failure(
  p_key_hash text,
  p_max_attempts integer,
  p_lockout_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.auth_login_attempt_windows%rowtype;
  v_now timestamptz := pg_catalog.now();
  v_attempts integer;
  v_locked_until timestamptz;
begin
  if p_key_hash !~ '^[a-f0-9]{64}$'
     or p_max_attempts < 3 or p_max_attempts > 20
     or p_lockout_seconds < 300 or p_lockout_seconds > 14400 then
    return pg_catalog.jsonb_build_object('status', 'invalid_input');
  end if;

  insert into public.auth_login_attempt_windows(key_hash)
  values (p_key_hash)
  on conflict (key_hash) do nothing;

  select *
    into v_row
    from public.auth_login_attempt_windows
   where key_hash = p_key_hash
   for update;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return pg_catalog.jsonb_build_object(
      'status', 'locked',
      'retry_after_seconds', pg_catalog.ceil(pg_catalog.date_part('epoch', v_row.locked_until - v_now))
    );
  end if;

  if v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then
    v_attempts := 0;
  else
    v_attempts := v_row.attempts;
  end if;

  v_attempts := v_attempts + 1;
  v_locked_until := case
    when v_attempts >= p_max_attempts then v_now + pg_catalog.make_interval(secs => p_lockout_seconds)
    else null
  end;

  update public.auth_login_attempt_windows
     set attempts = v_attempts,
         window_started_at = case
           when v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then v_now
           else v_row.window_started_at
         end,
         locked_until = v_locked_until,
         updated_at = v_now
   where key_hash = p_key_hash;

  delete from public.auth_login_attempt_windows
   where key_hash in (
     select key_hash
       from public.auth_login_attempt_windows
      where updated_at < v_now - interval '24 hours'
      order by updated_at
      limit 100
   );

  return pg_catalog.jsonb_build_object(
    'status', case when v_locked_until is null then 'recorded' else 'locked' end,
    'attempts', v_attempts,
    'retry_after_seconds', case when v_locked_until is null then 0 else p_lockout_seconds end
  );
end;
$$;

create or replace function public.clear_auth_login_attempts(p_key_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_key_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  delete from public.auth_login_attempt_windows where key_hash = p_key_hash;
  return true;
end;
$$;

revoke all on function public.check_auth_login_lock(text) from public, anon, authenticated;
revoke all on function public.record_auth_login_failure(text, integer, integer) from public, anon, authenticated;
revoke all on function public.clear_auth_login_attempts(text) from public, anon, authenticated;
grant execute on function public.check_auth_login_lock(text) to service_role;
grant execute on function public.record_auth_login_failure(text, integer, integer) to service_role;
grant execute on function public.clear_auth_login_attempts(text) to service_role;

     or p_max_attempts is null or p_max_attempts < 3 or p_max_attempts > 20
     or p_lockout_seconds < 300 or p_lockout_seconds > 14400 then
    return pg_catalog.jsonb_build_object('status', 'invalid_input');
  end if;

  insert into public.auth_login_attempt_windows(key_hash)
  values (p_key_hash)
  on conflict (key_hash) do nothing;

  select *
    into v_row
    from public.auth_login_attempt_windows
   where key_hash = p_key_hash
   for update;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return pg_catalog.jsonb_build_object(
      'status', 'locked',
      'retry_after_seconds', pg_catalog.ceil(pg_catalog.date_part('epoch', v_row.locked_until - v_now))
    );
  end if;

  if v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then
    v_attempts := 0;
  else
    v_attempts := v_row.attempts;
  end if;

  v_attempts := v_attempts + 1;
  v_locked_until := case
    when v_attempts >= p_max_attempts then v_now + pg_catalog.make_interval(secs => p_lockout_seconds)
    else null
  end;

  update public.auth_login_attempt_windows
     set attempts = v_attempts,
         window_started_at = case
           when v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then v_now
           else v_row.window_started_at
         end,
         locked_until = v_locked_until,
         updated_at = v_now
   where key_hash = p_key_hash;

  delete from public.auth_login_attempt_windows
   where key_hash in (
     select key_hash
       from public.auth_login_attempt_windows
      where updated_at < v_now - interval '24 hours'
      order by updated_at
      limit 100
   );

  return pg_catalog.jsonb_build_object(
    'status', case when v_locked_until is null then 'recorded' else 'locked' end,
    'attempts', v_attempts,
    'retry_after_seconds', case when v_locked_until is null then 0 else p_lockout_seconds end
  );
end;
$$;

create or replace function public.clear_auth_login_attempts(p_key_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_key_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  delete from public.auth_login_attempt_windows where key_hash = p_key_hash;
  return true;
end;
$$;

revoke all on function public.check_auth_login_lock(text) from public, anon, authenticated;
revoke all on function public.record_auth_login_failure(text, integer, integer) from public, anon, authenticated;
revoke all on function public.clear_auth_login_attempts(text) from public, anon, authenticated;
grant execute on function public.check_auth_login_lock(text) to service_role;
grant execute on function public.record_auth_login_failure(text, integer, integer) to service_role;
grant execute on function public.clear_auth_login_attempts(text) to service_role;
 then
    return pg_catalog.jsonb_build_object('allowed', false, 'retry_after_seconds', 0);
  end if;

  select attempts, locked_until
    into v_attempts, v_locked_until
    from public.auth_login_attempt_windows
   where key_hash = p_key_hash;

  if v_locked_until is not null and v_locked_until > v_now then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', pg_catalog.ceil(pg_catalog.date_part('epoch', v_locked_until - v_now))
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'attempts', coalesce(v_attempts, 0));
end;
$$;

create or replace function public.record_auth_login_failure(
  p_key_hash text,
  p_max_attempts integer,
  p_lockout_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.auth_login_attempt_windows%rowtype;
  v_now timestamptz := pg_catalog.now();
  v_attempts integer;
  v_locked_until timestamptz;
begin
  if p_key_hash !~ '^[a-f0-9]{64}$'
     or p_max_attempts < 3 or p_max_attempts > 20
     or p_lockout_seconds < 300 or p_lockout_seconds > 14400 then
    return pg_catalog.jsonb_build_object('status', 'invalid_input');
  end if;

  insert into public.auth_login_attempt_windows(key_hash)
  values (p_key_hash)
  on conflict (key_hash) do nothing;

  select *
    into v_row
    from public.auth_login_attempt_windows
   where key_hash = p_key_hash
   for update;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return pg_catalog.jsonb_build_object(
      'status', 'locked',
      'retry_after_seconds', pg_catalog.ceil(pg_catalog.date_part('epoch', v_row.locked_until - v_now))
    );
  end if;

  if v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then
    v_attempts := 0;
  else
    v_attempts := v_row.attempts;
  end if;

  v_attempts := v_attempts + 1;
  v_locked_until := case
    when v_attempts >= p_max_attempts then v_now + pg_catalog.make_interval(secs => p_lockout_seconds)
    else null
  end;

  update public.auth_login_attempt_windows
     set attempts = v_attempts,
         window_started_at = case
           when v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then v_now
           else v_row.window_started_at
         end,
         locked_until = v_locked_until,
         updated_at = v_now
   where key_hash = p_key_hash;

  delete from public.auth_login_attempt_windows
   where key_hash in (
     select key_hash
       from public.auth_login_attempt_windows
      where updated_at < v_now - interval '24 hours'
      order by updated_at
      limit 100
   );

  return pg_catalog.jsonb_build_object(
    'status', case when v_locked_until is null then 'recorded' else 'locked' end,
    'attempts', v_attempts,
    'retry_after_seconds', case when v_locked_until is null then 0 else p_lockout_seconds end
  );
end;
$$;

create or replace function public.clear_auth_login_attempts(p_key_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_key_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  delete from public.auth_login_attempt_windows where key_hash = p_key_hash;
  return true;
end;
$$;

revoke all on function public.check_auth_login_lock(text) from public, anon, authenticated;
revoke all on function public.record_auth_login_failure(text, integer, integer) from public, anon, authenticated;
revoke all on function public.clear_auth_login_attempts(text) from public, anon, authenticated;
grant execute on function public.check_auth_login_lock(text) to service_role;
grant execute on function public.record_auth_login_failure(text, integer, integer) to service_role;
grant execute on function public.clear_auth_login_attempts(text) to service_role;
