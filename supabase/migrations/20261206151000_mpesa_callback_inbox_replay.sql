-- Durable M-Pesa callback inbox closes the race between provider acceptance
-- and persistence of the CheckoutRequestID. Unmatched callbacks are retained
-- and replayed after the checkout reference becomes available.

create table if not exists public.mpesa_callback_inbox (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  checkout_request_id text not null,
  result_code integer not null,
  result_desc text not null default '',
  amount_kes numeric(12,2),
  receipt text,
  phone text,
  payload jsonb not null,
  processing_status text not null default 'waiting_for_payment'
    check (processing_status in ('waiting_for_payment','processed','rejected','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists mpesa_callback_inbox_checkout_status_idx
  on public.mpesa_callback_inbox(checkout_request_id, processing_status, received_at);

alter table public.mpesa_callback_inbox enable row level security;
revoke all on public.mpesa_callback_inbox from public, anon, authenticated;
grant all on public.mpesa_callback_inbox to service_role;

create or replace function private.dispatch_mpesa_stk_callback(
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
  v_order_type text;
  v_result jsonb;
  v_event_key text;
begin
  if p_checkout_request_id is null or length(trim(p_checkout_request_id)) = 0
     or p_result_code is null or p_payload is null then
    return jsonb_build_object('status', 'rejected', 'reason', 'invalid_callback_reference');
  end if;

  v_event_key := md5(concat_ws('|', p_checkout_request_id, p_result_code::text,
    coalesce(p_receipt, ''), p_payload::text));

  insert into public.mpesa_callback_inbox(
    event_key, checkout_request_id, result_code, result_desc,
    amount_kes, receipt, phone, payload
  ) values (
    v_event_key, p_checkout_request_id, p_result_code, coalesce(p_result_desc, ''),
    p_amount, p_receipt, p_phone, p_payload
  ) on conflict(event_key) do nothing;

  select pt.order_type into v_order_type
  from public.payment_transactions pt
  where pt.provider = 'mpesa' and pt.provider_checkout_id = p_checkout_request_id
  order by pt.created_at desc limit 1;

  if v_order_type is null then
    update public.mpesa_callback_inbox
      set processing_status = 'waiting_for_payment',
          attempts = attempts + 1,
          last_error = 'Checkout reference has not been persisted yet'
    where event_key = v_event_key;
    return jsonb_build_object('status', 'not_found', 'durable', true);
  end if;

  case v_order_type
    when 'verification_plus' then
      v_result := private.process_mpesa_verified_plus_callback(
        p_checkout_request_id, p_result_code, p_result_desc,
        p_amount, p_receipt, p_phone, p_payload
      );
    when 'digital_product' then
      v_result := private.process_mpesa_digital_product_callback(
        p_checkout_request_id, p_result_code, p_result_desc,
        p_amount, p_receipt, p_phone, p_payload
      );
    else
      v_result := private.process_mpesa_stk_callback(
        p_checkout_request_id, p_result_code, p_result_desc,
        p_amount, p_receipt, p_phone, p_payload
      );
  end case;

  update public.mpesa_callback_inbox
    set processing_status = case
      when v_result->>'status' in ('succeeded','duplicate','failed','cancelled','ignored') then 'processed'
      when v_result->>'status' = 'rejected' then 'rejected'
      else 'failed'
    end,
    attempts = attempts + 1,
    last_error = case when v_result->>'status' in ('rejected','unknown','not_found')
      then coalesce(v_result->>'reason', v_result->>'status') else null end,
    processed_at = case when v_result->>'status' in ('succeeded','duplicate','failed','cancelled','ignored')
      then now() else processed_at end
  where event_key = v_event_key;

  return coalesce(v_result, jsonb_build_object('status', 'unknown'));
end;
$$;

create or replace function private.replay_mpesa_callback_inbox(p_checkout_request_id text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_event record;
  v_result jsonb;
  v_processed integer := 0;
  v_waiting integer := 0;
begin
  for v_event in
    select * from public.mpesa_callback_inbox
    where checkout_request_id = p_checkout_request_id
      and processing_status in ('waiting_for_payment','failed')
    order by received_at
    for update
  loop
    v_result := private.dispatch_mpesa_stk_callback(
      v_event.checkout_request_id, v_event.result_code, v_event.result_desc,
      v_event.amount_kes, v_event.receipt, v_event.phone, v_event.payload
    );
    if v_result->>'status' in ('succeeded','duplicate','failed','cancelled','ignored') then
      v_processed := v_processed + 1;
    else
      v_waiting := v_waiting + 1;
    end if;
  end loop;
  return jsonb_build_object('processed', v_processed, 'waiting', v_waiting);
end;
$$;

revoke all on function private.dispatch_mpesa_stk_callback(text, integer, text, numeric, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function private.replay_mpesa_callback_inbox(text)
  from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.dispatch_mpesa_stk_callback(text, integer, text, numeric, text, text, jsonb)
  to service_role;
grant execute on function private.replay_mpesa_callback_inbox(text) to service_role;

create or replace function public.process_mpesa_callback_dispatch(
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
  select private.dispatch_mpesa_stk_callback(
    p_checkout_request_id, p_result_code, p_result_desc,
    p_amount, p_receipt, p_phone, p_payload
  );
$$;

create or replace function public.replay_mpesa_callback_inbox(p_checkout_request_id text)
returns jsonb
language sql
security invoker
set search_path = pg_catalog, private
as $$
  select private.replay_mpesa_callback_inbox(p_checkout_request_id);
$$;

revoke all on function public.process_mpesa_callback_dispatch(text, integer, text, numeric, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.replay_mpesa_callback_inbox(text)
  from public, anon, authenticated;
grant execute on function public.process_mpesa_callback_dispatch(text, integer, text, numeric, text, text, jsonb)
  to service_role;
grant execute on function public.replay_mpesa_callback_inbox(text) to service_role;
