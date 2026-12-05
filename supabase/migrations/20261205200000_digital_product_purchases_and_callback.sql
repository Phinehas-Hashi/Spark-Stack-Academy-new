-- Digital product entitlements and atomic M-Pesa fulfilment.
-- The catalogue itself is created by 20261205170000_founder_digital_product_catalogue.

create table if not exists public.digital_product_purchases (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.digital_products(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete restrict,
  payment_transaction_id uuid unique references public.payment_transactions(id) on delete restrict,
  amount_kes numeric(12,2) not null check (amount_kes >= 0),
  currency text not null default 'KES' check (currency = 'KES'),
  source text not null check (source in ('mpesa','free')),
  status text not null default 'granted' check (status in ('granted','refunded','revoked')),
  purchased_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint digital_product_purchase_source_check check (
    (source = 'free' and payment_transaction_id is null and amount_kes = 0)
    or (source = 'mpesa' and payment_transaction_id is not null and amount_kes > 0)
  ),
  unique(student_id, product_id)
);

create index if not exists digital_product_purchases_student_idx
  on public.digital_product_purchases(student_id, purchased_at desc);
create index if not exists digital_product_purchases_product_idx
  on public.digital_product_purchases(product_id, purchased_at desc);

-- Prevent two concurrent STK prompts for the same learner and product.
create unique index if not exists payment_transactions_one_open_digital_product_checkout_uidx
  on public.payment_transactions(payer_id, (metadata->>'digital_product_id'))
  where order_type = 'digital_product' and status in ('initiated', 'pending');

alter table public.digital_product_purchases enable row level security;
revoke all on public.digital_product_purchases from public, anon, authenticated;
grant all on public.digital_product_purchases to service_role;

create or replace function private.process_mpesa_digital_product_callback(
  p_checkout_request_id text,
  p_result_code integer,
  p_result_desc text,
  p_amount numeric,
  p_receipt text,
  p_phone text,
  p_payload jsonb
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_payment public.payment_transactions%rowtype;
  v_product public.digital_products%rowtype;
  v_product_id uuid;
  v_phone text;
begin
  select * into v_payment
  from public.payment_transactions
  where provider = 'mpesa'
    and provider_checkout_id = p_checkout_request_id
    and order_type = 'digital_product'
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_payment.status = 'succeeded' then
    return jsonb_build_object('status', 'duplicate');
  end if;

  if v_payment.status not in ('initiated', 'pending') then
    return jsonb_build_object('status', 'ignored');
  end if;

  if p_result_code is distinct from 0 then
    update public.payment_transactions
    set status = case when p_result_code = 1032 then 'cancelled' else 'failed' end,
        failure_code = p_result_code::text,
        provider_payload = coalesce(p_payload, '{}'::jsonb),
        updated_at = now()
    where id = v_payment.id;

    return jsonb_build_object(
      'status', case when p_result_code = 1032 then 'cancelled' else 'failed' end
    );
  end if;

  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');

  if p_amount is null
     or p_receipt is null
     or length(trim(p_receipt)) = 0
     or v_phone = ''
     or round(p_amount, 2) <> round(v_payment.amount_kes, 2)
     or v_phone <> regexp_replace(coalesce(v_payment.metadata->>'phone_number', ''), '[^0-9]', '', 'g')
     or exists (
       select 1 from public.payment_transactions
       where provider_receipt = p_receipt and id <> v_payment.id
     ) then
    return jsonb_build_object('status', 'rejected', 'reason', 'callback_validation_failed');
  end if;

  begin
    v_product_id := (v_payment.metadata->>'digital_product_id')::uuid;
  exception when others then
    return jsonb_build_object('status', 'rejected', 'reason', 'invalid_product_reference');
  end;

  select * into v_product
  from public.digital_products
  where id = v_product_id
  for update;

  if not found
     or v_product.currency <> 'KES'
     or round(coalesce((v_payment.metadata->>'digital_product_price_kes')::numeric, -1), 2)
        <> round(v_payment.amount_kes, 2) then
    return jsonb_build_object('status', 'rejected', 'reason', 'product_price_or_reference_mismatch');
  end if;

  update public.payment_transactions
  set status = 'succeeded',
      provider_receipt = trim(p_receipt),
      paid_at = now(),
      provider_payload = coalesce(p_payload, '{}'::jsonb),
      revenue_stream_key = 'digital_learning_marketplace',
      updated_at = now()
  where id = v_payment.id;

  insert into public.digital_product_purchases(
    product_id, student_id, payment_transaction_id, amount_kes, currency, source, status
  ) values (
    v_product.id, v_payment.payer_id, v_payment.id, v_payment.amount_kes, 'KES', 'mpesa', 'granted'
  )
  on conflict(student_id, product_id) do update
    set payment_transaction_id = excluded.payment_transaction_id,
        amount_kes = excluded.amount_kes,
        currency = excluded.currency,
        source = excluded.source,
        status = 'granted',
        purchased_at = now()
    where public.digital_product_purchases.source = 'free';

  perform private.post_payment_to_financial_ledger(
    v_payment.id,
    'digital_learning_marketplace',
    'academy_other_revenue',
    v_payment.amount_kes,
    v_payment.amount_kes,
    0,
    v_payment.payer_id,
    null,
    null,
    jsonb_build_object(
      'digital_product_id', v_product.id,
      'digital_product_title', v_product.title,
      'purchase_source', 'mpesa'
    )
  );

  return jsonb_build_object(
    'status', 'succeeded',
    'payment_id', v_payment.id,
    'order_type', 'digital_product'
  );
end;
$$;

revoke all on function private.process_mpesa_digital_product_callback(text, integer, text, numeric, text, text, jsonb)
  from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.process_mpesa_digital_product_callback(text, integer, text, numeric, text, text, jsonb)
  to service_role;

create or replace function public.process_mpesa_digital_product_callback(
  p_checkout_request_id text,
  p_result_code integer,
  p_result_desc text,
  p_amount numeric,
  p_receipt text,
  p_phone text,
  p_payload jsonb
) returns jsonb
language sql
security invoker
set search_path = pg_catalog, private
as $$
  select private.process_mpesa_digital_product_callback(
    p_checkout_request_id, p_result_code, p_result_desc, p_amount, p_receipt, p_phone, p_payload
  );
$$;

revoke all on function public.process_mpesa_digital_product_callback(text, integer, text, numeric, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.process_mpesa_digital_product_callback(text, integer, text, numeric, text, text, jsonb)
  to service_role;
