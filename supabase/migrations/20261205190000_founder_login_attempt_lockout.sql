create table if not exists public.auth_login_attempt_windows (
  key_hash text primary key check (key_hash ~ '^[a-f0-9]{64}$'),
  attempts integer not null default 0 check (attempts >= 0),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.auth_login_attempt_reservations (
  attempt_id uuid primary key,
  key_hash text not null references public.auth_login_attempt_windows(key_hash) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists auth_login_attempt_windows_updated_idx
  on public.auth_login_attempt_windows(updated_at);
create index if not exists auth_login_attempt_reservations_key_created_idx
  on public.auth_login_attempt_reservations(key_hash, created_at);

alter table public.auth_login_attempt_windows enable row level security;
alter table public.auth_login_attempt_reservations enable row level security;
revoke all on public.auth_login_attempt_windows, public.auth_login_attempt_reservations from public, anon, authenticated;
grant all on public.auth_login_attempt_windows, public.auth_login_attempt_reservations to service_role;

create or replace function public.reserve_auth_login_attempt(
  p_key_hash text,
  p_max_attempts integer,
  p_lockout_seconds integer,
  p_attempt_id uuid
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
  v_stale_count integer := 0;
  v_locked_until timestamptz;
begin
  if p_key_hash is null or p_key_hash !~ '^[a-f0-9]{64}$'
     or p_max_attempts is null or p_max_attempts < 3 or p_max_attempts > 20
     or p_lockout_seconds is null or p_lockout_seconds < 300 or p_lockout_seconds > 14400
     or p_attempt_id is null then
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

  if v_row.window_started_at < v_now - pg_catalog.make_interval(secs => p_lockout_seconds) then
    delete from public.auth_login_attempt_reservations where key_hash = p_key_hash;
    v_attempts := 0;
    v_locked_until := null;
  else
    delete from public.auth_login_attempt_reservations
     where key_hash = p_key_hash
       and created_at < v_now - interval '5 minutes';
    get diagnostics v_stale_count = row_count;
    v_attempts := greatest(v_row.attempts - v_stale_count, 0);
    v_locked_until := v_row.locked_until;
  end if;

  if v_locked_until is not null and v_locked_until > v_now then
    update public.auth_login_attempt_windows
       set attempts = v_attempts, updated_at = v_now
     where key_hash = p_key_hash;
    return pg_catalog.jsonb_build_object(
      'status', 'locked',
      'retry_after_seconds', pg_catalog.ceil(pg_catalog.date_part('epoch', v_locked_until - v_now))
    );
  end if;

  if v_attempts >= p_max_attempts then
    v_locked_until := v_now + pg_catalog.make_interval(secs => p_lockout_seconds);
    update public.auth_login_attempt_windows
       set attempts = v_attempts, locked_until = v_locked_until, updated_at = v_now
     where key_hash = p_key_hash;
    return pg_catalog.jsonb_build_object('status', 'locked', 'retry_after_seconds', p_lockout_seconds);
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

  insert into public.auth_login_attempt_reservations(attempt_id, key_hash)
  values (p_attempt_id, p_key_hash);

  delete from public.auth_login_attempt_windows
   where key_hash in (
     select key_hash
       from public.auth_login_attempt_windows
      where updated_at < v_now - interval '24 hours'
      order by updated_at
      limit 100
   );

  return pg_catalog.jsonb_build_object('status', 'reserved', 'attempts', v_attempts);
end;
$$;

create or replace function public.finalize_auth_login_attempt(
  p_attempt_id uuid,
  p_outcome text,
  p_max_attempts integer,
  p_lockout_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key_hash text;
  v_row public.auth_login_attempt_windows%rowtype;
  v_now timestamptz := pg_catalog.now();
  v_attempts integer;
  v_locked_until timestamptz;
begin
  if p_attempt_id is null or p_outcome is null
     or p_outcome not in ('success', 'failure', 'release')
     or p_max_attempts is null or p_max_attempts < 3 or p_max_attempts > 20
     or p_lockout_seconds is null or p_lockout_seconds < 300 or p_lockout_seconds > 14400 then
    return pg_catalog.jsonb_build_object('status', 'invalid_input');
  end if;

  select key_hash
    into v_key_hash
    from public.auth_login_attempt_reservations
   where attempt_id = p_attempt_id;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'reservation_missing');
  end if;

  select *
    into v_row
    from public.auth_login_attempt_windows
   where key_hash = v_key_hash
   for update;

  delete from public.auth_login_attempt_reservations
   where attempt_id = p_attempt_id;
  if not found then
    return pg_catalog.jsonb_build_object('status', 'reservation_missing');
  end if;

  if p_outcome = 'success' then
    delete from public.auth_login_attempt_reservations where key_hash = v_key_hash;
    update public.auth_login_attempt_windows
       set attempts = 0, window_started_at = v_now, locked_until = null, updated_at = v_now
     where key_hash = v_key_hash;
    return pg_catalog.jsonb_build_object('status', 'cleared');
  end if;

  v_attempts := v_row.attempts;
  v_locked_until := v_row.locked_until;

  if p_outcome = 'release' then
    v_attempts := greatest(v_attempts - 1, 0);
    if v_attempts < p_max_attempts then
      v_locked_until := null;
    end if;
  end if;

  update public.auth_login_attempt_windows
     set attempts = v_attempts, locked_until = v_locked_until, updated_at = v_now
   where key_hash = v_key_hash;

  return pg_catalog.jsonb_build_object(
    'status', case when v_locked_until is not null and v_locked_until > v_now then 'locked' else 'recorded' end,
    'retry_after_seconds', case
      when v_locked_until is not null and v_locked_until > v_now
      then pg_catalog.ceil(pg_catalog.date_part('epoch', v_locked_until - v_now))
      else 0
    end
  );
end;
$$;

revoke all on function public.reserve_auth_login_attempt(text, integer, integer, uuid) from public, anon, authenticated;
revoke all on function public.finalize_auth_login_attempt(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_auth_login_attempt(text, integer, integer, uuid) to service_role;
grant execute on function public.finalize_auth_login_attempt(uuid, text, integer, integer) to service_role;
