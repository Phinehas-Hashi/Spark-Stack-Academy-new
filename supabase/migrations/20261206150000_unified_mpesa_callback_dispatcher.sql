-- Unified M-Pesa callback dispatcher.
-- Keeps order-specific, atomic fulfilment functions but gives the webhook one
-- deterministic entry point. No historical payment rows are modified.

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
begin
  if p_checkout_request_id is null or length(trim(p_checkout_request_id)) = 0
     or p_result_code is null then
    return jsonb_build_object('status', 'rejected', 'reason', 'invalid_callback_reference');
  end if;

  select pt.order_type
    into v_order_type
  from public.payment_transactions pt
  where pt.provider = 'mpesa'
    and pt.provider_checkout_id = p_checkout_request_id
  order by pt.created_at desc
  limit 1;

  if v_order_type is null then
    return jsonb_build_object('status', 'not_found');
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

  return coalesce(v_result, jsonb_build_object('status', 'unknown'));
exception
  when others then
    -- Let the API return a retryable failure to Safaricom. Do not acknowledge
    -- a callback whose transaction and fulfilment could not be committed.
    raise;
end;
$$;

revoke all on function private.dispatch_mpesa_stk_callback(text, integer, text, numeric, text, text, jsonb)
  from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.dispatch_mpesa_stk_callback(text, integer, text, numeric, text, text, jsonb)
  to service_role;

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

revoke all on function public.process_mpesa_callback_dispatch(text, integer, text, numeric, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.process_mpesa_callback_dispatch(text, integer, text, numeric, text, text, jsonb)
  to service_role;
