-- XDigi Phase 3: fee snapshots and auditable settlement reconciliation.
-- This migration is additive. It does not call an undocumented refund API or alter Daraja flows.

alter table public.payment_transactions
  add column if not exists provider_fee_kes numeric(12,2),
  add column if not exists provider_net_kes numeric(12,2),
  add column if not exists provider_fee_percent numeric(7,4),
  add column if not exists provider_charge_amount numeric(12,2),
  add column if not exists provider_charge_currency text,
  add column if not exists provider_settlement_status text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='payment_transactions_provider_fee_nonnegative') then
    alter table public.payment_transactions add constraint payment_transactions_provider_fee_nonnegative
      check (provider_fee_kes is null or provider_fee_kes >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='payment_transactions_provider_net_nonnegative') then
    alter table public.payment_transactions add constraint payment_transactions_provider_net_nonnegative
      check (provider_net_kes is null or provider_net_kes >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='payment_transactions_provider_fee_percent_range') then
    alter table public.payment_transactions add constraint payment_transactions_provider_fee_percent_range
      check (provider_fee_percent is null or (provider_fee_percent >= 0 and provider_fee_percent <= 100));
  end if;
end $$;

create table if not exists public.xdigitex_settlement_reconciliations (
  id uuid primary key default gen_random_uuid(),
  payment_transaction_id uuid not null unique references public.payment_transactions(id) on delete restrict,
  provider_reference text not null unique,
  currency text not null default 'KES' check (currency='KES'),
  gross_amount_kes numeric(12,2) not null check (gross_amount_kes > 0),
  provider_fee_kes numeric(12,2),
  expected_net_kes numeric(12,2),
  statement_gross_kes numeric(12,2),
  statement_fee_kes numeric(12,2),
  statement_net_kes numeric(12,2),
  statement_reference text,
  gateway text,
  fee_percent numeric(7,4),
  reconciliation_status text not null default 'awaiting_statement'
    check (reconciliation_status in ('awaiting_provider_fee','awaiting_statement','matched','variance','manual_review')),
  variance_kes numeric(12,2),
  provider_snapshot jsonb not null default '{}'::jsonb,
  statement_snapshot jsonb not null default '{}'::jsonb,
  reconciled_by uuid references public.profiles(id),
  reconciled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists xdigitex_settlement_reconciliations_status_idx
  on public.xdigitex_settlement_reconciliations(reconciliation_status, created_at desc);

alter table public.xdigitex_settlement_reconciliations enable row level security;
revoke all on public.xdigitex_settlement_reconciliations from public, anon, authenticated;
grant select, insert, update on public.xdigitex_settlement_reconciliations to service_role;

create or replace function private.capture_xdigitex_settlement_snapshot()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_fee numeric(12,2);
  v_net numeric(12,2);
  v_fee_percent numeric(7,4);
  v_charge numeric(12,2);
  v_charge_currency text;
  v_gateway text;
  v_payload jsonb;
begin
  if new.provider <> 'xdigitex' or new.status <> 'succeeded'
     or old.status = 'succeeded' then
    return new;
  end if;

  v_payload := coalesce(new.provider_payload, '{}'::jsonb);
  if coalesce(v_payload->>'fee','') ~ '^[0-9]+([.][0-9]+)?$' then v_fee := (v_payload->>'fee')::numeric(12,2); end if;
  if coalesce(v_payload->>'net_amount','') ~ '^[0-9]+([.][0-9]+)?$' then v_net := (v_payload->>'net_amount')::numeric(12,2); end if;
  if coalesce(v_payload->>'fee_percent','') ~ '^[0-9]+([.][0-9]+)?$' then v_fee_percent := (v_payload->>'fee_percent')::numeric(7,4); end if;
  if coalesce(v_payload->>'charge_amount','') ~ '^[0-9]+([.][0-9]+)?$' then v_charge := (v_payload->>'charge_amount')::numeric(12,2); end if;
  v_charge_currency := nullif(upper(v_payload->>'charge_currency'),'');
  v_gateway := coalesce(nullif(v_payload->>'gateway',''), nullif(new.metadata->>'gateway',''));

  new.provider_fee_kes := coalesce(new.provider_fee_kes, v_fee);
  new.provider_net_kes := coalesce(new.provider_net_kes, v_net, case when v_fee is not null then new.amount_kes-v_fee else null end);
  new.provider_fee_percent := coalesce(new.provider_fee_percent, v_fee_percent);
  new.provider_charge_amount := coalesce(new.provider_charge_amount, v_charge);
  new.provider_charge_currency := coalesce(new.provider_charge_currency, v_charge_currency);
  new.provider_settlement_status := coalesce(new.provider_settlement_status, 'awaiting_statement');
  return new;
end;
$$;

drop trigger if exists trg_capture_xdigitex_settlement_snapshot on public.payment_transactions;
create trigger trg_capture_xdigitex_settlement_snapshot
before update of status on public.payment_transactions
for each row execute function private.capture_xdigitex_settlement_snapshot();

create or replace function private.create_xdigitex_reconciliation_record()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_payload jsonb;
  v_gateway text;
begin
  if new.provider <> 'xdigitex' or new.status <> 'succeeded' or old.status = 'succeeded' then
    return new;
  end if;
  v_payload := coalesce(new.provider_payload, '{}'::jsonb);
  v_gateway := coalesce(nullif(v_payload->>'gateway',''), nullif(new.metadata->>'gateway',''));
  insert into public.xdigitex_settlement_reconciliations(
    payment_transaction_id, provider_reference, currency, gross_amount_kes,
    provider_fee_kes, expected_net_kes, gateway, fee_percent,
    reconciliation_status, provider_snapshot
  ) values (
    new.id, coalesce(new.provider_receipt,new.provider_checkout_id), 'KES', new.amount_kes,
    new.provider_fee_kes, new.provider_net_kes, v_gateway, new.provider_fee_percent,
    case when new.provider_fee_kes is null or new.provider_net_kes is null
      then 'awaiting_provider_fee' else 'awaiting_statement' end,
    v_payload
  )
  on conflict (payment_transaction_id) do update set
    provider_fee_kes=excluded.provider_fee_kes,
    expected_net_kes=excluded.expected_net_kes,
    gateway=excluded.gateway,
    fee_percent=excluded.fee_percent,
    provider_snapshot=excluded.provider_snapshot,
    reconciliation_status=case
      when excluded.provider_fee_kes is null or excluded.expected_net_kes is null then 'awaiting_provider_fee'
      else 'awaiting_statement' end,
    updated_at=now();
  return new;
end;
$$;

drop trigger if exists trg_create_xdigitex_reconciliation_record on public.payment_transactions;
create trigger trg_create_xdigitex_reconciliation_record
after update of status on public.payment_transactions
for each row execute function private.create_xdigitex_reconciliation_record();

create or replace function private.record_xdigitex_statement_line(
  p_provider_reference text,
  p_statement_reference text,
  p_gross_kes numeric,
  p_fee_kes numeric,
  p_net_kes numeric,
  p_statement_snapshot jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_row public.xdigitex_settlement_reconciliations%rowtype;
  v_variance numeric(12,2);
begin
  if p_provider_reference is null or length(trim(p_provider_reference)) < 4
     or p_statement_reference is null or length(trim(p_statement_reference)) < 3
     or p_gross_kes is null or p_gross_kes <= 0
     or p_fee_kes is null or p_fee_kes < 0
     or p_net_kes is null or p_net_kes < 0
     or round(p_gross_kes-p_fee_kes,2) <> round(p_net_kes,2) then
    raise exception 'Invalid XDigi statement line';
  end if;

  select * into v_row from public.xdigitex_settlement_reconciliations
   where provider_reference=trim(p_provider_reference) for update;
  if not found then raise exception 'XDigi payment reconciliation record not found'; end if;
  if round(v_row.gross_amount_kes,2) <> round(p_gross_kes,2) then
    v_variance := round(p_gross_kes-v_row.gross_amount_kes,2);
  else
    v_variance := round(coalesce(v_row.expected_net_kes,p_net_kes)-p_net_kes,2);
  end if;

  update public.xdigitex_settlement_reconciliations set
    statement_reference=trim(p_statement_reference),
    statement_gross_kes=p_gross_kes,
    statement_fee_kes=p_fee_kes,
    statement_net_kes=p_net_kes,
    statement_snapshot=coalesce(p_statement_snapshot,'{}'::jsonb),
    variance_kes=v_variance,
    reconciliation_status=case when v_variance=0 then 'matched' else 'variance' end,
    reconciled_at=now(),
    updated_at=now()
  where id=v_row.id;
  update public.payment_transactions set
    provider_settlement_status=case when v_variance=0 then 'matched' else 'variance' end,
    updated_at=now()
  where id=v_row.payment_transaction_id;
  return jsonb_build_object('status',case when v_variance=0 then 'matched' else 'variance' end,
    'reconciliation_id',v_row.id,'variance_kes',v_variance);
end;
$$;

revoke all on function private.capture_xdigitex_settlement_snapshot() from public, anon, authenticated;
revoke all on function private.create_xdigitex_reconciliation_record() from public, anon, authenticated;
revoke all on function private.record_xdigitex_statement_line(text,text,numeric,numeric,numeric,jsonb) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.record_xdigitex_statement_line(text,text,numeric,numeric,numeric,jsonb) to service_role;

create or replace function public.record_xdigitex_statement_line(
  p_provider_reference text,
  p_statement_reference text,
  p_gross_kes numeric,
  p_fee_kes numeric,
  p_net_kes numeric,
  p_statement_snapshot jsonb default '{}'::jsonb
) returns jsonb
language sql
security invoker
set search_path = pg_catalog, private
as $$
  select private.record_xdigitex_statement_line(
    p_provider_reference,p_statement_reference,p_gross_kes,p_fee_kes,p_net_kes,p_statement_snapshot
  );
$$;
revoke all on function public.record_xdigitex_statement_line(text,text,numeric,numeric,numeric,jsonb) from public, anon, authenticated;
grant execute on function public.record_xdigitex_statement_line(text,text,numeric,numeric,numeric,jsonb) to service_role;
