-- Disposable PostgreSQL fixture for callback dispatcher/inbox integration tests.
-- Uses synthetic rows and stub settlement handlers; never connects to Supabase production.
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
  amount_kes numeric(12,2) not null default 0,
  payer_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  failure_code text,
  provider_payload jsonb,
  provider_receipt text,
  paid_at timestamptz,
  revenue_stream_key text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.profiles (id uuid primary key);
create table public.digital_products (
  id uuid primary key,
  title text not null,
  currency text not null default 'KES'
);

create table public.test_settlement_calls (
  id bigint generated always as identity primary key,
  checkout_request_id text not null,
  handler text not null,
  result_code integer not null,
  called_at timestamptz not null default now()
);

create or replace function private.post_payment_to_financial_ledger(
  uuid, text, text, numeric, numeric, numeric, uuid, uuid, uuid, jsonb
) returns void language plpgsql as $
begin
  return;
end;
$;

create or replace function private.process_mpesa_stk_callback(
  text, integer, text, numeric, text, text, jsonb
) returns jsonb language plpgsql as $$
begin
  insert into public.test_settlement_calls(checkout_request_id, handler, result_code)
  values ($1, 'general', $2);
  return jsonb_build_object('status', case when $2 = 0 then 'succeeded' else 'failed' end);
end;
$$;

create or replace function private.process_mpesa_digital_product_callback(
  text, integer, text, numeric, text, text, jsonb
) returns jsonb language plpgsql as $$
begin
  insert into public.test_settlement_calls(checkout_request_id, handler, result_code)
  values ($1, 'digital_product', $2);
  return jsonb_build_object('status', case when $2 = 0 then 'succeeded' else 'failed' end);
end;
$$;

create or replace function private.process_mpesa_verified_plus_callback(
  text, integer, text, numeric, text, text, jsonb
) returns jsonb language plpgsql as $$
begin
  insert into public.test_settlement_calls(checkout_request_id, handler, result_code)
  values ($1, 'verification_plus', $2);
  return jsonb_build_object('status', case when $2 = 0 then 'succeeded' else 'failed' end);
end;
$$;
