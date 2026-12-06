-- Minimal disposable schema to execute the production course settlement function.
-- All identities and payment data are synthetic. Never use against a live Supabase project.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end;
$$;

create schema if not exists private;

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_checkout_id text not null,
  order_type text not null,
  status text not null default 'pending',
  amount_kes numeric(12,2) not null,
  payer_id uuid not null,
  course_id uuid,
  enrollment_id uuid,
  institution_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  failure_code text,
  provider_payload jsonb,
  provider_receipt text,
  paid_at timestamptz,
  revenue_stream_key text,
  commission_rate_snapshot numeric(7,6),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table public.courses (
  id uuid primary key,
  instructor_id uuid not null,
  institution_id uuid
);
create table public.quizzes (
  id uuid primary key,
  status text,
  is_paid boolean,
  pricing_key text,
  course_id uuid
);
create table public.enrollments (
  id uuid primary key,
  course_id uuid not null,
  student_id uuid not null,
  status text not null,
  enrolled_at timestamptz
);
create table public.institution_invoices (
  id uuid primary key,
  status text,
  institution_id uuid,
  total_kes numeric(12,2),
  period_start date,
  period_end date
);
create table public.certificate_replacement_requests (
  id uuid primary key,
  student_id uuid,
  status text,
  certificate_id uuid,
  payment_transaction_id uuid,
  amount_kes numeric(12,2),
  updated_at timestamptz
);
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid,
  student_id uuid,
  course_id uuid,
  certificate_number text,
  verification_code text,
  issued_at timestamptz,
  status text,
  replacement_count integer default 0,
  last_replaced_at timestamptz,
  verification_data jsonb
);

create table public.student_memberships (
  student_id uuid primary key,
  plan_key text not null,
  status text not null,
  starts_at timestamptz,
  ends_at timestamptz,
  current_payment_transaction_id uuid,
  updated_at timestamptz not null default now()
);
create table public.assessment_access_grants (
  id bigint generated always as identity primary key,
  quiz_id uuid not null,
  student_id uuid not null,
  payment_transaction_id uuid not null unique,
  price_key text not null
);
create table public.certificate_verification_history (
  id bigint generated always as identity primary key,
  certificate_id uuid not null,
  student_id uuid not null,
  certificate_number text not null,
  verification_code text not null,
  status text not null,
  replacement_certificate_number text,
  replaced_at timestamptz not null default now()
);

create table public.commercial_settings (
  setting_key text primary key,
  value jsonb
);
create table public.instructor_ledger_entries (
  id bigint generated always as identity primary key,
  instructor_id uuid not null,
  payment_transaction_id uuid not null unique,
  gross_amount_kes numeric(12,2) not null,
  platform_amount_kes numeric(12,2) not null,
  instructor_amount_kes numeric(12,2) not null,
  commission_rate numeric(7,6) not null default 0.30,
  currency text not null,
  original_gross_amount numeric(12,2),
  exchange_rate_kes numeric(12,4)
);
create table public.financial_ledger_entries (
  id bigint generated always as identity primary key,
  account_code text not null
);
create table public.test_financial_posts (
  id bigint generated always as identity primary key,
  payment_transaction_id uuid not null unique,
  gross_amount numeric(12,2) not null,
  academy_amount numeric(12,2) not null,
  instructor_amount numeric(12,2) not null
);
create or replace function private.post_payment_to_financial_ledger(
  uuid, text, text, numeric, numeric, numeric, uuid, uuid, uuid, jsonb
) returns void language plpgsql as $$
begin
  insert into public.test_financial_posts(payment_transaction_id,gross_amount,academy_amount,instructor_amount)
  values ($1,$4,$5,$6)
  on conflict(payment_transaction_id) do nothing;
end;
$$;
