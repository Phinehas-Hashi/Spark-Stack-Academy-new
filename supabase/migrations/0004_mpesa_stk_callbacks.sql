-- Atomic, idempotent M-Pesa STK callback settlement.
create schema if not exists private;

create or replace function private.process_mpesa_stk_callback(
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
  v_course public.courses%rowtype;
  v_rate numeric(7,6) := 0.30;
  v_platform numeric(12,2);
  v_phone text;
begin
  select * into v_payment
  from public.payment_transactions
  where provider = 'mpesa' and provider_checkout_id = p_checkout_request_id
  for update;

  if not found then
    return jsonb_build_object('status','unknown');
  end if;

  if v_payment.status = 'succeeded' then
    return jsonb_build_object('status','duplicate');
  end if;

  if v_payment.status not in ('initiated','pending') then
    return jsonb_build_object('status','ignored');
  end if;

  if p_result_code is distinct from 0 then
    update public.payment_transactions
    set status = case when p_result_code = 1032 then 'cancelled' else 'failed' end,
        failure_code = p_result_code::text,
        provider_payload = coalesce(p_payload,'{}'::jsonb),
        updated_at = now()
    where id = v_payment.id;
    return jsonb_build_object('status',case when p_result_code = 1032 then 'cancelled' else 'failed' end);
  end if;

  v_phone := regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
  if p_amount is null
     or p_receipt is null or length(trim(p_receipt)) = 0
     or v_phone = ''
     or round(p_amount,2) <> round(v_payment.amount_kes,2)
     or v_phone <> regexp_replace(coalesce(v_payment.metadata->>'phone_number',''),'[^0-9]','','g')
     or exists (
       select 1 from public.payment_transactions
       where provider_receipt = p_receipt and id <> v_payment.id
     ) then
    return jsonb_build_object('status','rejected','reason','callback_validation_failed');
  end if;

  if v_payment.course_id is null or v_payment.enrollment_id is null then
    return jsonb_build_object('status','rejected','reason','missing_course_or_enrollment');
  end if;

  select * into v_course
  from public.courses
  where id = v_payment.course_id
  for update;

  if not found or v_course.institution_id is not null then
    return jsonb_build_object('status','rejected','reason','course_not_settleable');
  end if;

  update public.payment_transactions
  set status = 'succeeded',
      provider_receipt = trim(p_receipt),
      paid_at = now(),
      provider_payload = coalesce(p_payload,'{}'::jsonb),
      updated_at = now()
  where id = v_payment.id;

  update public.enrollments
  set status = 'active',
      enrolled_at = coalesce(enrolled_at,now())
  where id = v_payment.enrollment_id
    and course_id = v_payment.course_id
    and student_id = v_payment.payer_id;

  if not found then
    raise exception 'Matching pending enrolment was not found for payment %', v_payment.id;
  end if;

  select coalesce(nullif(value->>'rate','')::numeric,0.30)
  into v_rate
  from public.commercial_settings
  where setting_key = 'marketplace_commission';

  v_rate := coalesce(v_rate,0.30);
  if v_rate < 0 or v_rate > 1 then
    raise exception 'Marketplace commission setting is outside the permitted range';
  end if;

  v_platform := round(v_payment.amount_kes * v_rate,2);

  insert into public.instructor_ledger_entries(
    instructor_id,payment_transaction_id,gross_amount_kes,
    platform_amount_kes,instructor_amount_kes,commission_rate,
    currency,original_gross_amount,exchange_rate_kes
  ) values (
    v_course.instructor_id,v_payment.id,v_payment.amount_kes,
    v_platform,v_payment.amount_kes-v_platform,v_rate,
    'KES',v_payment.amount_kes,1
  ) on conflict (payment_transaction_id) do nothing;

  return jsonb_build_object('status','succeeded','payment_id',v_payment.id);
end;
$$;

revoke all on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
