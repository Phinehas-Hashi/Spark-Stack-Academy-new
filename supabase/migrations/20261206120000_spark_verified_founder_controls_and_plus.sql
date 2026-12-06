-- Spark Verified completion: founder-issued awards, lifecycle controls and Verified Plus catalogue.
alter table public.verification_records
  add column if not exists founder_granted_by uuid references public.profiles(id) on delete restrict,
  add column if not exists founder_grant_reason text;

alter table public.verification_records
  drop constraint if exists verification_record_internal_assignment;

alter table public.verification_records
  add constraint verification_record_assignment_source check (
    (
      subject_role in ('founder','admin')
      and internally_assigned = true
      and source_application_id is null
      and founder_granted_by is null
      and expires_at is null
    )
    or
    (
      subject_role in ('institution','instructor','student')
      and internally_assigned = false
      and expires_at is not null
      and (
        source_application_id is not null
        or founder_granted_by is not null
      )
    )
  );

create table if not exists public.verification_plus_plans (
  plan_key text primary key check (plan_key in ('monthly','annual')),
  display_name text not null,
  amount_kes numeric(12,2) not null default 0 check (amount_kes >= 0),
  currency text not null default 'KES' check (currency = 'KES'),
  billing_interval text not null check (billing_interval in ('month','year')),
  enabled boolean not null default false,
  benefits jsonb not null default '[]'::jsonb check (jsonb_typeof(benefits) = 'array'),
  updated_by uuid references public.profiles(id) on delete restrict,
  updated_at timestamptz not null default now(),
  constraint verification_plus_enabled_price check (enabled = false or amount_kes > 0)
);

insert into public.verification_plus_plans(plan_key,display_name,amount_kes,currency,billing_interval,enabled,benefits)
values
 ('monthly','Verified Plus Monthly',0,'KES','month',false,'[]'::jsonb),
 ('annual','Verified Plus Annual',0,'KES','year',false,'[]'::jsonb)
on conflict(plan_key) do nothing;

create table if not exists public.verification_plus_subscriptions (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('profile','institution')),
  subject_profile_id uuid references public.profiles(id) on delete restrict,
  subject_institution_id uuid references public.institutions(id) on delete restrict,
  plan_key text not null references public.verification_plus_plans(plan_key),
  status text not null default 'pending' check (status in ('pending','active','cancelled','expired','failed')),
  amount_kes numeric(12,2) not null check (amount_kes > 0),
  currency text not null default 'KES' check (currency='KES'),
  benefits_snapshot jsonb not null default '[]'::jsonb check (jsonb_typeof(benefits_snapshot)='array'),
  payment_transaction_id uuid references public.payment_transactions(id) on delete restrict,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verification_plus_subject_matches check (
    (subject_type='profile' and subject_profile_id is not null and subject_institution_id is null)
    or (subject_type='institution' and subject_institution_id is not null and subject_profile_id is null)
  )
);

create unique index if not exists verification_plus_one_active_profile
  on public.verification_plus_subscriptions(subject_profile_id)
  where subject_profile_id is not null and status in ('pending','active');
create unique index if not exists verification_plus_one_active_institution
  on public.verification_plus_subscriptions(subject_institution_id)
  where subject_institution_id is not null and status in ('pending','active');
create index if not exists verification_plus_status_period_idx
  on public.verification_plus_subscriptions(status,current_period_end);

alter table public.verification_plus_plans enable row level security;
alter table public.verification_plus_subscriptions enable row level security;
revoke all on public.verification_plus_plans,public.verification_plus_subscriptions from public,anon,authenticated;
grant all on public.verification_plus_plans,public.verification_plus_subscriptions to service_role;

-- Founder-only lifecycle operation. Reward grants are distinct from application approval.
create or replace function public.manage_spark_verification_record(
  p_actor_profile_id uuid,
  p_action text,
  p_subject_type text,
  p_subject_profile_id uuid default null,
  p_subject_institution_id uuid default null,
  p_reason text default '',
  p_validity_months integer default 12
) returns jsonb
language plpgsql
set search_path = ''
as $spark_manage$
declare
  v_actor_role text;
  v_actor_status text;
  v_target_role text;
  v_record public.verification_records%rowtype;
  v_now timestamptz := pg_catalog.now();
  v_expiry timestamptz;
  v_subject_role text;
begin
  if p_action is null or p_action not in ('grant','renew','suspend','reinstate','revoke')
    or p_subject_type is null or p_subject_type not in ('profile','institution')
    or p_validity_months is null
    or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_reason,''))) < 10
    or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_reason,''))) > 1000
    or p_validity_months < 1 or p_validity_months > 24 then
    return pg_catalog.jsonb_build_object('status','invalid_input');
  end if;

  select role::text,account_status into v_actor_role,v_actor_status
  from public.profiles where id=p_actor_profile_id;
  if v_actor_role is distinct from 'founder' or v_actor_status is distinct from 'active' then
    return pg_catalog.jsonb_build_object('status','forbidden');
  end if;

  if p_subject_type='profile' then
    if p_subject_profile_id is null or p_subject_institution_id is not null then
      return pg_catalog.jsonb_build_object('status','invalid_subject');
    end if;
    select role::text into v_target_role from public.profiles
      where id=p_subject_profile_id and account_status='active';
    if not found then return pg_catalog.jsonb_build_object('status','subject_not_found'); end if;
    if v_target_role not in ('instructor','student') then
      return pg_catalog.jsonb_build_object('status','protected_identity');
    end if;
    v_subject_role:=v_target_role;
    select * into v_record from public.verification_records
      where subject_profile_id=p_subject_profile_id for update;
  else
    if p_subject_institution_id is null or p_subject_profile_id is not null then
      return pg_catalog.jsonb_build_object('status','invalid_subject');
    end if;
    if not exists(select 1 from public.institutions where id=p_subject_institution_id) then
      return pg_catalog.jsonb_build_object('status','subject_not_found');
    end if;
    v_subject_role:='institution';
    select * into v_record from public.verification_records
      where subject_institution_id=p_subject_institution_id for update;
  end if;

  if p_action='grant' then
    if found and v_record.status in ('suspended','revoked') then
      return pg_catalog.jsonb_build_object('status','restricted_record');
    end if;
    v_expiry:=v_now + (p_validity_months::text || ' months')::interval;
    if p_subject_type='profile' then
      insert into public.verification_records(
        subject_type,subject_profile_id,subject_role,status,level,internally_assigned,
        issued_at,expires_at,approved_by,founder_granted_by,founder_grant_reason
      ) values('profile',p_subject_profile_id,v_subject_role,'verified','basic',false,
        v_now,v_expiry,p_actor_profile_id,p_actor_profile_id,pg_catalog.btrim(p_reason))
      on conflict(subject_profile_id) where subject_profile_id is not null do update set
        subject_role=excluded.subject_role,status='verified',level='basic',internally_assigned=false,
        issued_at=excluded.issued_at,expires_at=excluded.expires_at,suspended_at=null,revoked_at=null,
        approved_by=excluded.approved_by,source_application_id=null,
        founder_granted_by=excluded.founder_granted_by,founder_grant_reason=excluded.founder_grant_reason,
        updated_at=pg_catalog.now();
    else
      insert into public.verification_records(
        subject_type,subject_institution_id,subject_role,status,level,internally_assigned,
        issued_at,expires_at,approved_by,founder_granted_by,founder_grant_reason
      ) values('institution',p_subject_institution_id,'institution','verified','basic',false,
        v_now,v_expiry,p_actor_profile_id,p_actor_profile_id,pg_catalog.btrim(p_reason))
      on conflict(subject_institution_id) where subject_institution_id is not null do update set
        subject_role='institution',status='verified',level='basic',internally_assigned=false,
        issued_at=excluded.issued_at,expires_at=excluded.expires_at,suspended_at=null,revoked_at=null,
        approved_by=excluded.approved_by,source_application_id=null,
        founder_granted_by=excluded.founder_granted_by,founder_grant_reason=excluded.founder_grant_reason,
        updated_at=pg_catalog.now();
    end if;
  elsif not found then
    return pg_catalog.jsonb_build_object('status','record_not_found');
  elsif v_record.internally_assigned or v_record.subject_role in ('founder','admin') then
    return pg_catalog.jsonb_build_object('status','protected_identity');
  elsif p_action='renew' then
    if v_record.status not in ('verified','expired') then
      return pg_catalog.jsonb_build_object('status','invalid_transition');
    end if;
    update public.verification_records set status='verified',
      issued_at=case when expires_at is null or expires_at<=v_now then v_now else issued_at end,
      expires_at=greatest(coalesce(expires_at,v_now),v_now)+(p_validity_months::text || ' months')::interval,
      suspended_at=null,revoked_at=null,updated_at=v_now
    where id=v_record.id;
  elsif p_action='suspend' then
    if v_record.status<>'verified' then return pg_catalog.jsonb_build_object('status','invalid_transition'); end if;
    update public.verification_records set status='suspended',suspended_at=v_now,updated_at=v_now where id=v_record.id;
    update public.verification_entitlements set status='expired',updated_at=v_now
      where (subject_profile_id=p_subject_profile_id or subject_institution_id=p_subject_institution_id)
        and status='active';
  elsif p_action='reinstate' then
    if v_record.status<>'suspended' then return pg_catalog.jsonb_build_object('status','invalid_transition'); end if;
    update public.verification_records set status='verified',suspended_at=null,
      expires_at=greatest(coalesce(expires_at,v_now),v_now)+(p_validity_months::text || ' months')::interval,
      updated_at=v_now where id=v_record.id;
  elsif p_action='revoke' then
    if v_record.status='revoked' then return pg_catalog.jsonb_build_object('status','invalid_transition'); end if;
    update public.verification_records set status='revoked',revoked_at=v_now,updated_at=v_now where id=v_record.id;
    update public.verification_entitlements set status='revoked',updated_at=v_now
      where (subject_profile_id=p_subject_profile_id or subject_institution_id=p_subject_institution_id)
        and status='active';
  end if;

  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
  values(p_actor_profile_id,'spark_verification_founder_'||p_action,'verification_records',
    coalesce(p_subject_profile_id,p_subject_institution_id)::text,
    pg_catalog.jsonb_build_object('subject_type',p_subject_type,'subject_role',v_subject_role,
      'reason',pg_catalog.btrim(p_reason),'validity_months',p_validity_months));
  return pg_catalog.jsonb_build_object('status','success','action',p_action);
end;
$spark_manage$;

revoke all on function public.manage_spark_verification_record(uuid,text,text,uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.manage_spark_verification_record(uuid,text,text,uuid,uuid,text,integer) to service_role;

create or replace function public.configure_spark_verified_plus_plan(
  p_actor_profile_id uuid,
  p_plan_key text,
  p_amount_kes numeric,
  p_enabled boolean,
  p_benefits jsonb
) returns jsonb
language plpgsql
set search_path = ''
as $spark_plan$
declare
  v_role text;
  v_status text;
begin
  select role::text,account_status into v_role,v_status from public.profiles where id=p_actor_profile_id;
  if v_role is distinct from 'founder' or v_status is distinct from 'active' then
    return pg_catalog.jsonb_build_object('status','forbidden');
  end if;
  if p_plan_key is null or p_plan_key not in ('monthly','annual') or p_amount_kes is null or p_amount_kes<0
    or p_enabled is null or (p_enabled and p_amount_kes<=0) or p_benefits is null or jsonb_typeof(p_benefits)<>'array'
    or pg_catalog.jsonb_array_length(p_benefits)>12 then
    return pg_catalog.jsonb_build_object('status','invalid_input');
  end if;
  if exists(select 1 from pg_catalog.jsonb_array_elements(p_benefits) x
    where pg_catalog.jsonb_typeof(x)<>'string' or pg_catalog.char_length(x#>>'{}')>120) then
    return pg_catalog.jsonb_build_object('status','invalid_benefits');
  end if;
  update public.verification_plus_plans set amount_kes=p_amount_kes,enabled=p_enabled,
    benefits=p_benefits,updated_by=p_actor_profile_id,updated_at=pg_catalog.now()
  where plan_key=p_plan_key;
  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
  values(p_actor_profile_id,'spark_verified_plus_plan_updated','verification_plus_plans',p_plan_key,
    pg_catalog.jsonb_build_object('amount_kes',p_amount_kes,'enabled',p_enabled,'benefits',p_benefits));
  return pg_catalog.jsonb_build_object('status','success','plan_key',p_plan_key);
end;
$spark_plan$;

revoke all on function public.configure_spark_verified_plus_plan(uuid,text,numeric,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.configure_spark_verified_plus_plan(uuid,text,numeric,boolean,jsonb) to service_role;
