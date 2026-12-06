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
  created_at timestamptz not null default now()
);

create table public.test_settlement_calls (
  id bigint generated always as identity primary key,
  checkout_request_id text not null,
  handler text not null,
  result_code integer not null,
  called_at timestamptz not null default now()
);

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
