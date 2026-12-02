-- Registration metadata, location lock and three-month change request eligibility.
alter table public.profiles
  add column if not exists instructor_expertise text,
  add column if not exists country text,
  add column if not exists region text,
  add column if not exists location_locked_at timestamptz,
  add column if not exists location_last_changed_at timestamptz,
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists privacy_accepted_at timestamptz;

create table if not exists public.profile_location_change_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  current_country text,
  current_region text,
  requested_country text not null,
  requested_region text not null,
  reason text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists profile_location_requests_profile_status_idx
  on public.profile_location_change_requests(profile_id,status,created_at desc);
alter table public.profile_location_change_requests enable row level security;

create or replace function public.prevent_unapproved_profile_location_change()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
  if (old.country is distinct from new.country or old.region is distinct from new.region)
     and old.country is not null
     and current_setting('app.approved_location_change',true) is distinct from 'yes' then
    raise exception 'PROFILE_LOCATION_LOCKED';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_location_lock on public.profiles;
create trigger profiles_location_lock
before update of country,region on public.profiles
for each row execute function public.prevent_unapproved_profile_location_change();

create or replace function private.approve_profile_location_change(p_request_id uuid,p_reviewer_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $body$
declare req public.profile_location_change_requests%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  select * into req from public.profile_location_change_requests where id=p_request_id for update;
  if not found or req.status <> 'pending' then raise exception 'LOCATION_REQUEST_NOT_PENDING'; end if;
  if coalesce((select location_last_changed_at from public.profiles where id=req.profile_id),
              (select location_locked_at from public.profiles where id=req.profile_id),
              (select created_at from public.profiles where id=req.profile_id)) > pg_catalog.now() - interval '3 months' then
    raise exception 'LOCATION_CHANGE_COOLDOWN';
  end if;
  perform pg_catalog.set_config('app.approved_location_change','yes',true);
  update public.profiles set country=req.requested_country,region=req.requested_region,
    location_last_changed_at=pg_catalog.now(),updated_at=pg_catalog.now() where id=req.profile_id;
  update public.profile_location_change_requests set status='approved',reviewed_by=p_reviewer_id,reviewed_at=pg_catalog.now() where id=p_request_id;
  return pg_catalog.jsonb_build_object('ok',true,'profile_id',req.profile_id);
end;
$body$;
revoke all on function private.approve_profile_location_change(uuid,uuid) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.approve_profile_location_change(uuid,uuid) to service_role;
grant all on public.profile_location_change_requests to service_role;
