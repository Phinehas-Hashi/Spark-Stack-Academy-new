-- Verified Plus M-Pesa settlement integration.
alter table public.payment_transactions
  drop constraint if exists payment_transactions_order_type_check;
alter table public.payment_transactions
  add constraint payment_transactions_order_type_check
  check (order_type in ('course','membership','subscription','bundle','mentorship','digital_product','bootcamp','service','assessment','certificate','certificate_replacement','payout','refund','verification_plus'));

drop index if exists public.verification_plus_one_active_profile;
drop index if exists public.verification_plus_one_active_institution;
create unique index if not exists verification_plus_one_pending_profile
  on public.verification_plus_subscriptions(subject_profile_id)
  where subject_profile_id is not null and status='pending';
create unique index if not exists verification_plus_one_pending_institution
  on public.verification_plus_subscriptions(subject_institution_id)
  where subject_institution_id is not null and status='pending';

insert into public.commercial_revenue_streams(
  stream_key,name,category,phase,description,status,enabled,requires_founder_approval,configuration
) values(
  'spark_verified_plus','Spark Verified Plus','b2b2c','core',
  'Recurring monthly and annual Verified Plus subscriptions layered on active Basic Verified.',
  'proposed',false,true,'{"billing":"recurring","providers":["mpesa"]}'::jsonb
) on conflict(stream_key) do nothing;

create or replace function private.process_mpesa_verified_plus_callback(
  p_checkout_request_id text,
  p_result_code integer,
  p_result_desc text,
  p_amount numeric,
  p_receipt text,
  p_phone text,
  p_payload jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $verified_plus$
declare
  v_payment public.payment_transactions%rowtype;
  v_subscription public.verification_plus_subscriptions%rowtype;
  v_plan public.verification_plus_plans%rowtype;
  v_phone text;
  v_subject_type text;
  v_profile_id uuid;
  v_institution_id uuid;
  v_plan_key text;
  v_period interval;
  v_start timestamptz := now();
  v_end timestamptz;
begin
  select * into v_payment from public.payment_transactions
  where provider='mpesa' and provider_checkout_id=p_checkout_request_id
  for update;
  if not found or v_payment.order_type<>'verification_plus' then
    return jsonb_build_object('status','not_found');
  end if;
  if v_payment.status='succeeded' then return jsonb_build_object('status','duplicate'); end if;
  if v_payment.status not in ('initiated','pending') then return jsonb_build_object('status','ignored'); end if;

  select * into v_subscription from public.verification_plus_subscriptions
  where payment_transaction_id=v_payment.id for update;
  if not found or v_subscription.status<>'pending' then
    return jsonb_build_object('status','rejected','reason','subscription_not_pending');
  end if;

  if p_result_code is distinct from 0 then
    update public.payment_transactions set
      status=case when p_result_code=1032 then 'cancelled' else 'failed' end,
      failure_code=p_result_code::text,provider_payload=coalesce(p_payload,'{}'::jsonb),updated_at=now()
    where id=v_payment.id;
    update public.verification_plus_subscriptions set
      status=case when p_result_code=1032 then 'cancelled' else 'failed' end,updated_at=now()
    where id=v_subscription.id;
    return jsonb_build_object('status',case when p_result_code=1032 then 'cancelled' else 'failed' end);
  end if;

  v_phone:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
  if p_amount is null or p_receipt is null or length(trim(p_receipt))=0 or v_phone=''
    or v_payment.currency<>'KES' or v_subscription.currency<>'KES'
    or round(p_amount,2)<>round(v_payment.amount_kes,2)
    or v_phone<>regexp_replace(coalesce(v_payment.metadata->>'phone_number',''),'[^0-9]','','g')
    or exists(select 1 from public.payment_transactions where provider_receipt=p_receipt and id<>v_payment.id) then
    return jsonb_build_object('status','rejected','reason','callback_validation_failed');
  end if;

  v_subject_type:=v_payment.metadata->>'subject_type';
  v_plan_key:=v_payment.metadata->>'plan_key';
  v_profile_id:=nullif(v_payment.metadata->>'subject_profile_id','')::uuid;
  v_institution_id:=nullif(v_payment.metadata->>'subject_institution_id','')::uuid;
  if v_subject_type not in ('profile','institution')
    or (v_subject_type='profile' and (v_profile_id is null or v_institution_id is not null
      or v_payment.payer_id is distinct from v_profile_id or v_payment.institution_id is not null))
    or (v_subject_type='institution' and (v_institution_id is null or v_profile_id is not null
      or v_payment.institution_id is distinct from v_institution_id
      or not exists(select 1 from public.institutions i
        where i.id=v_institution_id and (
          i.created_by=v_payment.payer_id
          or exists(select 1 from public.institution_members m where m.institution_id=i.id
            and m.profile_id=v_payment.payer_id and m.member_role='owner' and m.status='active')
        ))))
    or v_subscription.subject_type<>v_subject_type
    or v_subscription.subject_profile_id is distinct from v_profile_id
    or v_subscription.subject_institution_id is distinct from v_institution_id
    or v_subscription.plan_key is distinct from v_plan_key
    or round(v_subscription.amount_kes,2)<>round(v_payment.amount_kes,2)
    or round(coalesce(nullif(v_payment.metadata->>'plan_amount_kes','')::numeric,0),2)<>round(v_payment.amount_kes,2) then
    return jsonb_build_object('status','rejected','reason','invalid_verified_plus_order');
  end if;

  select * into v_plan from public.verification_plus_plans where plan_key=v_plan_key;
  if not found then return jsonb_build_object('status','rejected','reason','verified_plus_plan_missing'); end if;
  if v_payment.metadata->>'billing_interval'='month' then v_period:=interval '1 month';
  elsif v_payment.metadata->>'billing_interval'='year' then v_period:=interval '1 year';
  else return jsonb_build_object('status','rejected','reason','invalid_billing_interval');
  end if;

  if v_subject_type='profile' then
    if not exists(select 1 from public.verification_records r join public.profiles p on p.id=r.subject_profile_id
      where r.subject_profile_id=v_profile_id and r.status='verified' and r.internally_assigned=false
      and r.expires_at>now() and p.account_status='active' and p.role::text in ('instructor','student')) then
      return jsonb_build_object('status','rejected','reason','basic_verification_not_active');
    end if;
  else
    if not exists(select 1 from public.verification_records r
      where r.subject_institution_id=v_institution_id and r.status='verified'
      and r.internally_assigned=false and r.expires_at>now()) then
      return jsonb_build_object('status','rejected','reason','basic_verification_not_active');
    end if;
  end if;

  v_end:=v_start+v_period;
  update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),
    paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),updated_at=now()
    where id=v_payment.id;

  update public.verification_plus_subscriptions set status='expired',updated_at=now()
    where status='active' and (
      (v_profile_id is not null and subject_profile_id=v_profile_id)
      or (v_institution_id is not null and subject_institution_id=v_institution_id)
    ) and id<>v_subscription.id;

  update public.verification_plus_subscriptions set status='active',
    current_period_start=v_start,current_period_end=v_end,cancelled_at=null,updated_at=now()
    where id=v_subscription.id;

  update public.verification_entitlements set status='expired',updated_at=now()
    where source='plus' and benefit_code='verified_plus' and status='active'
      and ((v_profile_id is not null and subject_profile_id=v_profile_id)
        or (v_institution_id is not null and subject_institution_id=v_institution_id));

  insert into public.verification_entitlements(
    subject_type,subject_profile_id,subject_institution_id,benefit_code,source,status,starts_at,ends_at
  ) values(v_subject_type,v_profile_id,v_institution_id,'verified_plus','plus','active',v_start,v_end);

  return jsonb_build_object('status','succeeded','payment_id',v_payment.id,'subscription_id',v_subscription.id,'ends_at',v_end);
end;
$verified_plus$;

revoke all on function private.process_mpesa_verified_plus_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.process_mpesa_verified_plus_callback(text,integer,text,numeric,text,text,jsonb) to service_role;


-- Expose the settlement function only through an invoker-security wrapper
-- that is executable exclusively by service_role.
create or replace function public.process_mpesa_verified_plus_callback(
  p_checkout_request_id text,p_result_code integer,p_result_desc text,
  p_amount numeric,p_receipt text,p_phone text,p_payload jsonb
) returns jsonb
language sql
security invoker
set search_path = pg_catalog, private
as $wrapper$
  select private.process_mpesa_verified_plus_callback(
    p_checkout_request_id,p_result_code,p_result_desc,p_amount,p_receipt,p_phone,p_payload
  );
$wrapper$;
revoke all on function public.process_mpesa_verified_plus_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.process_mpesa_verified_plus_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
