-- Durable Xdigitex webhook inbox.
-- Webhooks are untrusted notifications: this table records delivery only.
-- Settlement must independently query Xdigitex's authenticated status API.
create table if not exists public.xdigitex_webhook_inbox (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  provider_reference text not null,
  event_type text not null check (event_type in ('payment.completed','payment.failed')),
  payload jsonb not null,
  processing_status text not null default 'waiting_for_payment'
    check (processing_status in ('waiting_for_payment','pending_verification','verified','processed','rejected','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  received_at timestamptz not null default now(),
  verified_at timestamptz,
  processed_at timestamptz
);

create index if not exists xdigitex_webhook_inbox_reference_status_idx
  on public.xdigitex_webhook_inbox(provider_reference, processing_status, received_at);

create index if not exists payment_transactions_xdigitex_status_idx
  on public.payment_transactions(provider, status, created_at desc)
  where provider = 'xdigitex';

alter table public.xdigitex_webhook_inbox enable row level security;
revoke all on public.xdigitex_webhook_inbox from public, anon, authenticated;
grant all on public.xdigitex_webhook_inbox to service_role;

comment on table public.xdigitex_webhook_inbox is
  'Durable Xdigitex webhook delivery inbox. Payloads are untrusted; verify each reference against the authenticated provider status API before settlement.';
