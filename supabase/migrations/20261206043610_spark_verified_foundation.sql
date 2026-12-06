-- Spark Verified foundation. Applied to production as migration 20261206043610 on 2026-12-06.
create table public.verification_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_profile_id uuid not null references public.profiles(id) on delete restrict,
  subject_type text not null check (subject_type in ('profile','institution')),
  subject_profile_id uuid references public.profiles(id) on delete restrict,
  subject_institution_id uuid references public.institutions(id) on delete restrict,
  subject_role text not null check (subject_role in ('institution','instructor','student')),
  status text not null default 'draft' check (status in ('draft','pending','needs_information','approved','rejected','withdrawn')),
  applicant_statement text not null default '' check (char_length(applicant_statement) <= 2000),
  submitted_at timestamptz,
  decided_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint verification_application_subject_matches check (
    (subject_type='profile' and subject_profile_id is not null and subject_institution_id is null and subject_role in ('instructor','student'))
    or
    (subject_type='institution' and subject_institution_id is not null and subject_profile_id is null and subject_role='institution')
  )
);
create unique index verification_applications_profile_open_uidx on public.verification_applications(subject_profile_id)
  where subject_profile_id is not null and status in ('draft','pending','needs_information');
create unique index verification_applications_institution_open_uidx on public.verification_applications(subject_institution_id)
  where subject_institution_id is not null and status in ('draft','pending','needs_information');
create index verification_applications_status_submitted_idx on public.verification_applications(status,submitted_at desc);
create index verification_applications_applicant_idx on public.verification_applications(applicant_profile_id,updated_at desc);

create table public.verification_evidence (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.verification_applications(id) on delete cascade,
  storage_path text not null unique,
  document_type text not null check (document_type in ('identity_document','institution_registration','teaching_credential','enrolment_evidence','authorisation_document','supporting_document')),
  original_filename text not null check (char_length(original_filename) between 1 and 180),
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes bigint not null check (size_bytes between 1 and 4194304),
  upload_status text not null default 'awaiting_upload' check (upload_status in ('awaiting_upload','uploaded','rejected')),
  uploaded_at timestamptz,
  review_status text not null default 'pending' check (review_status in ('pending','accepted','rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index verification_evidence_application_idx on public.verification_evidence(application_id,created_at);

create table public.verification_records (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('profile','institution')),
  subject_profile_id uuid references public.profiles(id) on delete restrict,
  subject_institution_id uuid references public.institutions(id) on delete restrict,
  subject_role text not null check (subject_role in ('founder','admin','institution','instructor','student')),
  status text not null default 'verified' check (status in ('verified','suspended','expired','revoked')),
  level text not null default 'basic' check (level in ('basic')),
  internally_assigned boolean not null default false,
  issued_at timestamptz not null default now(),
  expires_at timestamptz,
  suspended_at timestamptz,
  revoked_at timestamptz,
  approved_by uuid references public.profiles(id) on delete restrict,
  source_application_id uuid references public.verification_applications(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verification_record_subject_matches check (
    (subject_type='profile' and subject_profile_id is not null and subject_institution_id is null and subject_role in ('founder','admin','instructor','student'))
    or
    (subject_type='institution' and subject_institution_id is not null and subject_profile_id is null and subject_role='institution')
  ),
  constraint verification_record_internal_assignment check (
    (subject_role in ('founder','admin') and internally_assigned=true and source_application_id is null and expires_at is null)
    or
    (subject_role in ('institution','instructor','student') and internally_assigned=false and source_application_id is not null and expires_at is not null)
  )
);
create unique index verification_records_profile_uidx on public.verification_records(subject_profile_id) where subject_profile_id is not null;
create unique index verification_records_institution_uidx on public.verification_records(subject_institution_id) where subject_institution_id is not null;
create index verification_records_status_expiry_idx on public.verification_records(status,expires_at);

-- Existing active Founder and Administrator accounts receive their internal identity marks.
-- These records are not applicant-approved and carry no annual expiry.
insert into public.verification_records (
  subject_type,subject_profile_id,subject_role,status,level,internally_assigned,
  issued_at,expires_at,approved_by,source_application_id
)
select
  'profile',
  p.id,
  p.role::text,
  'verified',
  'basic',
  true,
  pg_catalog.now(),
  null,
  coalesce(
    (select f.id from public.profiles f where f.role::text='founder' and f.account_status='active' limit 1),
    p.id
  ),
  null
from public.profiles p
where p.role::text in ('founder','admin') and p.account_status='active'
on conflict (subject_profile_id) where subject_profile_id is not null do nothing;


create table public.verification_reviews (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.verification_applications(id) on delete restrict,
  reviewer_profile_id uuid not null references public.profiles(id) on delete restrict,
  decision text not null check (decision in ('approved','rejected','more_information_required','suspended','reinstated')),
  reason text not null default '' check (char_length(reason) <= 1000),
  created_at timestamptz not null default now()
);
create index verification_reviews_application_idx on public.verification_reviews(application_id,created_at desc);

create table public.verification_entitlements (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('profile','institution')),
  subject_profile_id uuid references public.profiles(id) on delete restrict,
  subject_institution_id uuid references public.institutions(id) on delete restrict,
  benefit_code text not null check (benefit_code ~ '^[a-z][a-z0-9_]{1,63}$'),
  source text not null check (source in ('basic','plus')),
  status text not null default 'active' check (status in ('active','expired','revoked')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verification_entitlement_subject_matches check (
    (subject_type='profile' and subject_profile_id is not null and subject_institution_id is null)
    or
    (subject_type='institution' and subject_institution_id is not null and subject_profile_id is null)
  )
);
create index verification_entitlements_subject_idx on public.verification_entitlements(subject_type,subject_profile_id,subject_institution_id,status);

alter table public.verification_applications enable row level security;
alter table public.verification_evidence enable row level security;
alter table public.verification_records enable row level security;
alter table public.verification_reviews enable row level security;
alter table public.verification_entitlements enable row level security;
revoke all on public.verification_applications,public.verification_evidence,public.verification_records,public.verification_reviews,public.verification_entitlements from public,anon,authenticated;
grant all on public.verification_applications,public.verification_evidence,public.verification_records,public.verification_reviews,public.verification_entitlements to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('spark-verification-evidence','spark-verification-evidence',false,4194304,array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.review_spark_verification_application(
  p_application_id uuid,p_actor_profile_id uuid,p_decision text,p_reason text default ''
)
returns jsonb language plpgsql set search_path = '' as $spark_verified$
declare
  v_application public.verification_applications%rowtype;
  v_actor_role text;
  v_actor_status text;
  v_applicant_role text;
  v_applicant_status text;
  v_new_status text;
begin
  if p_decision not in ('approved','rejected','more_information_required')
    or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_reason,'')))>1000
    or (p_decision<>'approved' and pg_catalog.char_length(pg_catalog.btrim(coalesce(p_reason,'')))<10) then
    return pg_catalog.jsonb_build_object('status','invalid_input');
  end if;

  select role::text,account_status into v_actor_role,v_actor_status from public.profiles where id=p_actor_profile_id;
  if v_actor_role is distinct from 'founder' or v_actor_status is distinct from 'active' then
    return pg_catalog.jsonb_build_object('status','forbidden');
  end if;

  select * into v_application from public.verification_applications where id=p_application_id for update;
  if not found then return pg_catalog.jsonb_build_object('status','not_found'); end if;
  if v_application.status not in ('pending','needs_information') then
    return pg_catalog.jsonb_build_object('status','not_reviewable');
  end if;
  if exists (select 1 from public.verification_evidence where application_id=v_application.id and (upload_status<>'uploaded' or uploaded_at is null))
    or not exists (select 1 from public.verification_evidence where application_id=v_application.id) then
    return pg_catalog.jsonb_build_object('status','evidence_incomplete');
  end if;

  select role::text,account_status into v_applicant_role,v_applicant_status
    from public.profiles where id=v_application.applicant_profile_id;
  if v_applicant_status is distinct from 'active' then
    return pg_catalog.jsonb_build_object('status','applicant_inactive');
  end if;
  if v_application.subject_type='profile' and v_applicant_role is distinct from v_application.subject_role then
    return pg_catalog.jsonb_build_object('status','subject_role_changed');
  end if;
  if v_application.subject_type='institution' then
    if v_applicant_role is distinct from 'institution_owner' then
      return pg_catalog.jsonb_build_object('status','applicant_not_owner');
    end if;
    if not exists (
      select 1 from public.institutions i where i.id=v_application.subject_institution_id
      and (i.created_by=v_application.applicant_profile_id or exists (
        select 1 from public.institution_members m where m.institution_id=i.id
        and m.profile_id=v_application.applicant_profile_id and m.member_role='owner' and m.status='active'
      ))
    ) then return pg_catalog.jsonb_build_object('status','applicant_not_owner'); end if;
  end if;

  if p_decision='approved' and exists (
    select 1 from public.verification_records r
    where (
      (v_application.subject_profile_id is not null and r.subject_profile_id=v_application.subject_profile_id)
      or
      (v_application.subject_institution_id is not null and r.subject_institution_id=v_application.subject_institution_id)
    )
    and r.status in ('suspended','revoked')
  ) then
    return pg_catalog.jsonb_build_object('status','verification_restricted');
  end if;

  v_new_status:=case when p_decision='approved' then 'approved' when p_decision='rejected' then 'rejected' else 'needs_information' end;

  if p_decision='approved' then
    if v_application.subject_profile_id is not null then
      insert into public.verification_records(subject_type,subject_profile_id,subject_role,status,level,internally_assigned,issued_at,expires_at,approved_by,source_application_id)
      values('profile',v_application.subject_profile_id,v_application.subject_role,'verified','basic',false,pg_catalog.now(),pg_catalog.now()+interval '12 months',p_actor_profile_id,v_application.id)
      on conflict(subject_profile_id) where subject_profile_id is not null do update set
        subject_role=excluded.subject_role,status='verified',level='basic',internally_assigned=false,
        issued_at=excluded.issued_at,expires_at=excluded.expires_at,suspended_at=null,revoked_at=null,
        approved_by=excluded.approved_by,source_application_id=excluded.source_application_id,updated_at=pg_catalog.now();
    else
      insert into public.verification_records(subject_type,subject_institution_id,subject_role,status,level,internally_assigned,issued_at,expires_at,approved_by,source_application_id)
      values('institution',v_application.subject_institution_id,'institution','verified','basic',false,pg_catalog.now(),pg_catalog.now()+interval '12 months',p_actor_profile_id,v_application.id)
      on conflict(subject_institution_id) where subject_institution_id is not null do update set
        subject_role='institution',status='verified',level='basic',internally_assigned=false,
        issued_at=excluded.issued_at,expires_at=excluded.expires_at,suspended_at=null,revoked_at=null,
        approved_by=excluded.approved_by,source_application_id=excluded.source_application_id,updated_at=pg_catalog.now();
    end if;
  end if;

  if p_decision in ('approved','rejected') then
    update public.verification_evidence
      set review_status=case when p_decision='approved' then 'accepted' else 'rejected' end,
          reviewed_by=p_actor_profile_id,
          reviewed_at=pg_catalog.now()
      where application_id=v_application.id;
  end if;

  update public.verification_applications set status=v_new_status,
    decided_at=case when p_decision='more_information_required' then null else pg_catalog.now() end,
    updated_at=pg_catalog.now() where id=v_application.id;
  insert into public.verification_reviews(application_id,reviewer_profile_id,decision,reason)
    values(v_application.id,p_actor_profile_id,p_decision,pg_catalog.btrim(coalesce(p_reason,'')));
  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
    values(p_actor_profile_id,'spark_verification_'||p_decision,'verification_applications',v_application.id::text,
      pg_catalog.jsonb_build_object('subject_type',v_application.subject_type,'subject_role',v_application.subject_role,'reason',pg_catalog.btrim(coalesce(p_reason,''))));
  return pg_catalog.jsonb_build_object('status',v_new_status,'application_id',v_application.id);
end;
$spark_verified$;
revoke all on function public.review_spark_verification_application(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_spark_verification_application(uuid,uuid,text,text) to service_role;
