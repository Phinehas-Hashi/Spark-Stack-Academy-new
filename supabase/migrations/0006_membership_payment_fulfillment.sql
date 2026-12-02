-- Premium membership entitlement and atomic M-Pesa fulfilment.
create table if not exists public.student_memberships (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.profiles(id) on delete cascade,
  plan_key text not null check (plan_key in ('premium_monthly','premium_annual')),
  status text not null default 'active' check (status in ('active','expired','cancelled')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  current_payment_transaction_id uuid not null references public.payment_transactions(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists student_memberships_status_ends_idx
  on public.student_memberships(status,ends_at);
alter table public.student_memberships enable row level security;

create or replace function private.process_mpesa_stk_callback(
  p_checkout_request_id text,p_result_code integer,p_result_desc text,
  p_amount numeric,p_receipt text,p_phone text,p_payload jsonb
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_payment public.payment_transactions%rowtype;
  v_course public.courses%rowtype;
  v_rate numeric(7,6) := 0.30;
  v_platform numeric(12,2);
  v_phone text;
  v_plan_key text;
  v_duration interval;
begin
  select * into v_payment from public.payment_transactions
  where provider='mpesa' and provider_checkout_id=p_checkout_request_id for update;
  if not found then return jsonb_build_object('status','unknown'); end if;
  if v_payment.status='succeeded' then return jsonb_build_object('status','duplicate'); end if;
  if v_payment.status not in ('initiated','pending') then return jsonb_build_object('status','ignored'); end if;

  if p_result_code is distinct from 0 then
    update public.payment_transactions set
      status=case when p_result_code=1032 then 'cancelled' else 'failed' end,
      failure_code=p_result_code::text,provider_payload=coalesce(p_payload,'{}'::jsonb),updated_at=now()
    where id=v_payment.id;
    return jsonb_build_object('status',case when p_result_code=1032 then 'cancelled' else 'failed' end);
  end if;

  v_phone := regexp_replace(coalesce(p_phone,''),'\\D','','g');
  if p_amount is null or p_receipt is null or length(trim(p_receipt))=0 or v_phone=''
     or round(p_amount,2)<>round(v_payment.amount_kes,2)
     or v_phone<>regexp_replace(coalesce(v_payment.metadata->>'phone_number',''),'\\D','','g')
     or exists(select 1 from public.payment_transactions where provider_receipt=p_receipt and id<>v_payment.id) then
    return jsonb_build_object('status','rejected','reason','callback_validation_failed');
  end if;

  if v_payment.order_type='course' then
    if v_payment.course_id is null or v_payment.enrollment_id is null then
      return jsonb_build_object('status','rejected','reason','missing_course_or_enrollment');
    end if;
    select * into v_course from public.courses where id=v_payment.course_id for update;
    if not found or v_course.institution_id is not null then
      return jsonb_build_object('status','rejected','reason','course_not_settleable');
    end if;
    update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),
      paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),updated_at=now() where id=v_payment.id;
    update public.enrollments set status='active',enrolled_at=coalesce(enrolled_at,now())
      where id=v_payment.enrollment_id and course_id=v_payment.course_id and student_id=v_payment.payer_id;
    if not found then raise exception 'Matching pending enrolment was not found for payment %',v_payment.id; end if;
    select coalesce(nullif(value->>'rate','')::numeric,0.30) into v_rate
      from public.commercial_settings where setting_key='marketplace_commission';
    v_rate:=coalesce(v_rate,0.30);
    if v_rate<0 or v_rate>1 then raise exception 'Marketplace commission setting is outside the permitted range'; end if;
    v_platform:=round(v_payment.amount_kes*v_rate,2);
    insert into public.instructor_ledger_entries(
      instructor_id,payment_transaction_id,gross_amount_kes,platform_amount_kes,
      instructor_amount_kes,commission_rate,currency,original_gross_amount,exchange_rate_kes
    ) values(v_course.instructor_id,v_payment.id,v_payment.amount_kes,v_platform,
      v_payment.amount_kes-v_platform,v_rate,'KES',v_payment.amount_kes,1)
    on conflict(payment_transaction_id) do nothing;
  elsif v_payment.order_type='membership' then
    v_plan_key:=v_payment.metadata->>'plan_key';
    if v_plan_key not in ('premium_monthly','premium_annual') or v_payment.payer_id is null
       or v_payment.course_id is not null or v_payment.enrollment_id is not null then
      return jsonb_build_object('status','rejected','reason','invalid_membership_order');
    end if;
    v_duration:=case when v_plan_key='premium_annual' then interval '1 year' else interval '1 month' end;
    update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),
      paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),updated_at=now() where id=v_payment.id;
    insert into public.student_memberships(student_id,plan_key,status,starts_at,ends_at,current_payment_transaction_id)
    values(v_payment.payer_id,v_plan_key,'active',now(),now()+v_duration,v_payment.id)
    on conflict(student_id) do update set
      plan_key=excluded.plan_key,status='active',
      starts_at=case when public.student_memberships.status='active' and public.student_memberships.ends_at>now()
        then public.student_memberships.starts_at else now() end,
      ends_at=greatest(public.student_memberships.ends_at,now())+v_duration,
      current_payment_transaction_id=excluded.current_payment_transaction_id,updated_at=now();
  else
    return jsonb_build_object('status','rejected','reason','unsupported_order_type');
  end if;
  return jsonb_build_object('status','succeeded','payment_id',v_payment.id,'order_type',v_payment.order_type);
end;
$$;
revoke all on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
