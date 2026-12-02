-- Institution billing: founder-configured onboarding, platform subscription and add-on service fees.
create table if not exists public.institution_fee_catalog (
 id uuid primary key default gen_random_uuid(),
 fee_key text not null unique,
 name text not null,
 description text not null default '',
 fee_type text not null check (fee_type in ('onboarding','monthly_platform','annual_platform','service')),
 amount_kes numeric(12,2) not null check (amount_kes >= 0),
 is_active boolean not null default true,
 is_required boolean not null default false,
 created_by uuid references public.profiles(id),
 updated_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.institution_invoices (
 id uuid primary key default gen_random_uuid(),
 institution_id uuid not null references public.institutions(id) on delete restrict,
 invoice_number text not null unique,
 status text not null default 'draft' check (status in ('draft','issued','partially_paid','paid','overdue','void')),
 currency text not null default 'KES' check (currency='KES'),
 subtotal_kes numeric(12,2) not null default 0 check (subtotal_kes >= 0),
 total_kes numeric(12,2) not null default 0 check (total_kes >= 0),
 issued_at timestamptz,
 due_at timestamptz,
 period_start date,
 period_end date,
 notes text not null default '',
 created_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (period_end is null or period_start is null or period_end >= period_start)
);
create table if not exists public.institution_invoice_items (
 id uuid primary key default gen_random_uuid(),
 invoice_id uuid not null references public.institution_invoices(id) on delete cascade,
 fee_catalog_id uuid references public.institution_fee_catalog(id) on delete set null,
 description text not null,
 quantity numeric(10,2) not null default 1 check (quantity > 0),
 unit_amount_kes numeric(12,2) not null check (unit_amount_kes >= 0),
 line_total_kes numeric(12,2) generated always as (round(quantity * unit_amount_kes,2)) stored,
 created_at timestamptz not null default now()
);
create table if not exists public.institution_billing_payments (
 id uuid primary key default gen_random_uuid(),
 invoice_id uuid not null references public.institution_invoices(id) on delete restrict,
 institution_id uuid not null references public.institutions(id) on delete restrict,
 payment_transaction_id uuid references public.payment_transactions(id) on delete set null,
 amount_kes numeric(12,2) not null check (amount_kes > 0),
 provider text not null default 'mpesa',
 provider_reference text,
 status text not null default 'pending' check (status in ('pending','succeeded','failed','reversed')),
 paid_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.institutions
 add column if not exists billing_status text not null default 'not_configured' check (billing_status in ('not_configured','trial','current','past_due','suspended')),
 add column if not exists billing_cycle text check (billing_cycle in ('monthly','annual')),
 add column if not exists onboarding_fee_paid_at timestamptz,
 add column if not exists next_billing_at timestamptz;
create index if not exists institution_invoices_org_status_idx on public.institution_invoices(institution_id,status,created_at desc);
create index if not exists institution_billing_payments_org_idx on public.institution_billing_payments(institution_id,status,created_at desc);
alter table public.institution_fee_catalog enable row level security;
alter table public.institution_invoices enable row level security;
alter table public.institution_invoice_items enable row level security;
alter table public.institution_billing_payments enable row level security;
