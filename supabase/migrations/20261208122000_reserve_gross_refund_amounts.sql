-- Reserve the customer's gross requested refund, not only the net disbursement.
-- This prevents a second request from reclaiming the provider fee that was retained.
create or replace function private.request_payment_refund(
  p_payment_transaction_id uuid,
  p_payer_id uuid,
  p_amount_kes numeric,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_payment public.payment_transactions%rowtype;
  v_reserved_gross numeric(12,2);
  v_id uuid;
begin
  select * into v_payment
  from public.payment_transactions
  where id = p_payment_transaction_id
  for update;

  if not found or v_payment.payer_id <> p_payer_id or v_payment.status <> 'succeeded' then
    raise exception 'Only your successful payment can be refunded';
  end if;
  if p_amount_kes is null or p_amount_kes <= 0
     or length(trim(coalesce(p_reason, ''))) < 10
     or p_amount_kes > v_payment.amount_kes then
    raise exception 'Enter a valid refund amount and reason';
  end if;

  select coalesce(sum(coalesce(requested_amount_kes, amount_kes)), 0)
  into v_reserved_gross
  from public.payment_refund_requests
  where payment_transaction_id = v_payment.id
    and status not in ('rejected', 'failed');

  -- Include historical refund accounting as a lower bound for requests created
  -- before gross requested amounts were recorded.
  v_reserved_gross := greatest(v_reserved_gross, coalesce(v_payment.refunded_amount_kes, 0));
  if round(v_reserved_gross + p_amount_kes, 2) > round(v_payment.amount_kes, 2) then
    raise exception 'Refund amount exceeds the remaining refundable balance';
  end if;

  insert into public.payment_refund_requests(
    payment_transaction_id, payer_id, amount_kes, requested_amount_kes, reason, status
  )
  values(
    v_payment.id, p_payer_id, p_amount_kes, p_amount_kes,
    left(trim(p_reason), 1000), 'requested'
  )
  returning id into v_id;

  insert into public.payment_refund_events(
    refund_request_id, actor_profile_id, event_type, previous_status, new_status, note
  )
  values(
    v_id, p_payer_id, 'requested', null, 'requested',
    left(trim(p_reason), 500)
  );

  return jsonb_build_object('success', true, 'refund_request_id', v_id, 'status', 'requested');
end;
$function$;

revoke all on function private.request_payment_refund(uuid, uuid, numeric, text) from public, anon, authenticated;
grant execute on function private.request_payment_refund(uuid, uuid, numeric, text) to service_role;
