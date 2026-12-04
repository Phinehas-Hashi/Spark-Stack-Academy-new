create sequence if not exists public.institution_application_reference_seq;

alter table public.institutions
  add column if not exists application_reference text,
  add column if not exists institution_type text,
  add column if not exists country text,
  add column if not exists region text,
  add column if not exists physical_address text,
  add column if not exists official_email text,
  add column if not exists official_phone text,
  add column if not exists website text,
  add column if not exists representative_name text,
  add column if not exists representative_title text,
  add column if not exists application_documents jsonb not null default '[]'::jsonb,
  add column if not exists application_submitted_at timestamptz,
  add column if not exists review_notes text,
  add column if not exists requested_information text,
  add column if not exists more_info_requested_at timestamptz;

alter table public.institutions drop constraint if exists institutions_application_status_check;
alter table public.institutions add constraint institutions_application_status_check
  check (application_status in ('pending','under_review','more_information_required','approved','rejected','suspended'));

create unique index if not exists institutions_application_reference_uidx
  on public.institutions(application_reference) where application_reference is not null;
create index if not exists institutions_created_by_status_idx
  on public.institutions(created_by, application_status, created_at desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('institution-applications','institution-applications',false,10485760,array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public=false, file_size_limit=10485760, allowed_mime_types=array['application/pdf','image/jpeg','image/png'];

comment on column public.institutions.application_documents is 'Private Storage object metadata for institution application evidence; never store public URLs.';
comment on column public.institutions.application_reference is 'Human-readable institution application reference.';
