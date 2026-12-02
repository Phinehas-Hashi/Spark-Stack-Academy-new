-- Unified commercial and payment foundation.
-- Preserve historical commission rates while setting 30% as the new default.
alter table public.instructor_ledger_entries
  drop constraint if exists instructor_commission_split;

alter table public.instructor_ledger_entries
  add column if not exists commission_rate numeric(7,6);

update public.instructor_ledger_entries
set commission_rate = case
  when gross_amount_kes > 0 then round(platform_amount_kes / gross_amount_kes, 6)
  else 0.30
end
where commission_rate is null;

alter table public.instructor_ledger_entries
  alter column commission_rate set default 0.30,
  alter column commission_rate set not null;

alter table public.instructor_ledger_entries
  add constraint instructor_commission_split_snapshot
  check (
    commission_rate >= 0 and commission_rate <= 1
    and platform_amount_kes = round(gross_amount_kes * commission_rate, 2)
    and instructor_amount_kes = gross_amount_kes - platform_amount_kes
  );

alter table public.instructor_ledger_entries
  add column if not exists currency text not null default 'KES'
    check (currency in ('KES','USD')),
  add column if not exists original_gross_amount numeric(14,2),
  add column if not exists exchange_rate_kes numeric(18,8) not null default 1
    check (exchange_rate_kes > 0);

update public.instructor_ledger_entries
set original_gross_amount = gross_amount_kes
where original_gross_amount is null;

alter table public.instructor_ledger_entries
  alter column original_gross_amount set not null;

alter table public.payment_transactions
  add column if not exists amount_original numeric(14,2),
  add column if not exists currency text not null default 'KES'
    check (currency in ('KES','USD')),
  add column if not exists exchange_rate_kes numeric(18,8) not null default 1
    check (exchange_rate_kes > 0),
  add column if not exists course_id uuid references public.courses(id),
  add column if not exists order_type text not null default 'course'
    check (order_type in ('course','membership','subscription','bundle','mentorship','digital_product','bootcamp','service')),
  add column if not exists idempotency_key text,
  add column if not exists provider_event_id text,
  add column if not exists provider_payment_id text,
  add column if not exists failure_code text,
  add column if not exists paid_at timestamptz,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

update public.payment_transactions
set amount_original = amount_kes
where amount_original is null;

alter table public.payment_transactions
  alter column amount_original set not null;

create unique index if not exists payment_transactions_idempotency_uidx
  on public.payment_transactions(idempotency_key)
  where idempotency_key is not null;

create unique index if not exists payment_transactions_provider_event_uidx
  on public.payment_transactions(provider_event_id)
  where provider_event_id is not null;

create unique index if not exists payment_transactions_provider_payment_uidx
  on public.payment_transactions(provider, provider_payment_id)
  where provider_payment_id is not null;

create index if not exists payment_transactions_course_status_idx
  on public.payment_transactions(course_id,status,created_at desc);

create table if not exists public.commercial_settings (
  setting_key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

insert into public.commercial_settings(setting_key,value,description)
values
  ('marketplace_commission', '{"rate":0.30,"academy_percent":30,"instructor_percent":70}'::jsonb, 'Default instructor marketplace commission. Historical ledger entries retain their original rate.'),
  ('base_currency', '{"currency":"KES"}'::jsonb, 'Academy base accounting currency.'),
  ('international_checkout_currency', '{"currency":"USD"}'::jsonb, 'International student checkout currency.'),
  ('payment_providers', '{"mpesa":{"enabled":false,"currency":"KES"},"paypal":{"enabled":false,"currency":"USD"}}'::jsonb, 'Provider activation remains disabled until credentials, merchant verification and callback validation are complete.')
on conflict (setting_key) do nothing;

create table if not exists public.platform_pricing_history (
  id uuid primary key default gen_random_uuid(),
  pricing_id uuid,
  pricing_key text not null,
  previous_amount_kes numeric(12,2),
  new_amount_kes numeric(12,2) not null,
  changed_by uuid references public.profiles(id),
  reason text not null default '',
  effective_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.commercial_settings enable row level security;
alter table public.platform_pricing_history enable row level security;

create index if not exists platform_pricing_history_key_idx
  on public.platform_pricing_history(pricing_key,effective_at desc);
