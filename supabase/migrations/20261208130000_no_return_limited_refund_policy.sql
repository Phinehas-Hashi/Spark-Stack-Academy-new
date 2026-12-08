-- No-Return, Limited-Refund Policy: persist the customer's exceptional basis
-- and the exact policy version acknowledged when the request was submitted.
alter table public.payment_refund_requests
  add column if not exists exception_type text,
  add column if not exists refund_policy_version text,
  add column if not exists policy_acknowledged_at timestamptz;

alter table public.payment_refund_requests
  drop constraint if exists payment_refund_exception_type_check;
alter table public.payment_refund_requests
  add constraint payment_refund_exception_type_check
  check (
    exception_type is null or exception_type in (
      'duplicate_payment',
      'non_delivery',
      'academy_error',
      'academy_cancellation',
      'legal_requirement'
    )
  );

comment on column public.payment_refund_requests.exception_type is
  'Customer-claimed exception category; it is a review reason, not automatic refund eligibility.';
comment on column public.payment_refund_requests.refund_policy_version is
  'Version of the limited-refund policy acknowledged by the customer at submission.';
comment on column public.payment_refund_requests.policy_acknowledged_at is
  'Server timestamp recording customer acknowledgement of the refund policy.';

-- Remove both earlier RPC signatures before replacing the private implementation.
drop function if exists public.request_payment_refund(uuid, uuid, numeric, text);
drop function if exists private.request_payment_refund(uuid, uuid, numeric, text);

create or replace function private.request_payment_refund(
  p_payment_transaction_id uuid,
  p_payer_id uuid,
  p_amount_kes numeric,
  p_reason text,
  p_exception_type text,
  p_policy_version text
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
  if p_exception_type is null or p_exception_type not in (
    'duplicate_payment','non_delivery','academy_error',
    'academy_cancellation','legal_requirement'
  ) then
    raise exception 'Refund requests are considered only for listed exceptional circumstances';
  end if;
  if p_policy_version is null or p_policy_version <> '2026-12-08-v1' then
    raise exception 'The refund policy version is not current; reload the form and try again';
  end if;

  select * into v_payment
  from public.payment_transactions
  where id = p_payment_transaction_id
  for update;

  if not found or v_payment.payer_id <> p_payer_id or v_payment.status <> 'succeeded' then
    raise exception 'Only your successful payment can be reviewed';
  end if;
  if p_amount_kes is null or p_amount_kes <= 0
     or length(trim(coalesce(p_reason, ''))) < 10
     or p_amount_kes > v_payment.amount_kes then
    raise exception 'Enter a valid review amount and reason';
  end if;

  select coalesce(sum(coalesce(requested_amount_kes, amount_kes)), 0)
  into v_reserved_gross
  from public.payment_refund_requests
  where payment_transaction_id = v_payment.id
    and status not in ('rejected', 'failed');

  v_reserved_gross := greatest(v_reserved_gross, coalesce(v_payment.refunded_amount_kes, 0));
  if round(v_reserved_gross + p_amount_kes, 2) > round(v_payment.amount_kes, 2) then
    raise exception 'Requested amount exceeds the remaining payment balance';
  end if;

  insert into public.payment_refund_requests(
    payment_transaction_id, payer_id, amount_kes, requested_amount_kes,
    reason, status, exception_type, refund_policy_version, policy_acknowledged_at
  )
  values(
    v_payment.id, p_payer_id, p_amount_kes, p_amount_kes,
    left(trim(p_reason), 1000), 'requested', p_exception_type,
    p_policy_version, now()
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

revoke all on function private.request_payment_refund(uuid, uuid, numeric, text, text, text) from public, anon, authenticated;
grant execute on function private.request_payment_refund(uuid, uuid, numeric, text, text, text) to service_role;

-- Expose the revised six-argument RPC through the public API schema.
drop function if exists public.request_payment_refund(uuid, uuid, numeric, text);

create or replace function public.request_payment_refund(
  p_payment_transaction_id uuid,
  p_payer_id uuid,
  p_amount_kes numeric,
  p_reason text,
  p_exception_type text,
  p_policy_version text
)
returns jsonb
language sql
security invoker
set search_path to 'pg_catalog', 'public', 'private'
as $function$
  select private.request_payment_refund(
    p_payment_transaction_id, p_payer_id, p_amount_kes,
    p_reason, p_exception_type, p_policy_version
  );
$function$;

revoke all on function public.request_payment_refund(uuid, uuid, numeric, text, text, text) from public, anon, authenticated;
grant execute on function public.request_payment_refund(uuid, uuid, numeric, text, text, text) to service_role;
