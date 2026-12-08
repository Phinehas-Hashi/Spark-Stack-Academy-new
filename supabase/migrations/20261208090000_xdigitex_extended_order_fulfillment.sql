-- Extend XDigi settlement to Academy digital products and Verified Plus.
-- Existing Daraja-specific settlement functions and historical rows remain untouched.

alter table public.digital_product_purchases
  drop constraint if exists digital_product_purchase_source_check;
alter table public.digital_product_purchases
  add constraint digital_product_purchase_source_check check (
    (source = 'free' and payment_transaction_id is null and amount_kes = 0)
    or (source in ('mpesa','xdigitex') and payment_transaction_id is not null and amount_kes > 0)
  );

create or replace function private.process_xdigitex_extended_payment(
  p_checkout_request_id text,
  p_result_code integer,
  p_result_desc text,
  p_amount numeric,
  p_receipt text,
  p_payload jsonb
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_payment public.payment_transactions%rowtype;
  v_product public.digital_products%rowtype;
  v_product_id uuid;
  v_purchase public.digital_product_purchases%rowtype;
  v_subscription public.verification_plus_subscriptions%rowtype;
  v_plan public.verification_plus_plans%rowtype;
  v_subject_type text;
  v_profile_id uuid;
  v_institution_id uuid;
  v_plan_key text;
  v_period interval;
  v_start timestamptz := now();
  v_end timestamptz;
begin
  select * into v_payment
  from public.payment_transactions
  where provider='xdigitex'
    and provider_checkout_id=p_checkout_request_id
    and order_type in ('digital_product','verification_plus')
  for update;

  if not found then return jsonb_build_object('status','unknown'); end if;
  if v_payment.status='succeeded' then return jsonb_build_object('status','duplicate'); end if;
  if v_payment.status not in ('initiated','pending') then return jsonb_build_object('status','ignored'); end if;

  if p_result_code is distinct from 0 then
    update public.payment_transactions set
      status=case when p_result_code=1032 then 'cancelled' else 'failed' end,
      failure_code=p_result_code::text,
      provider_payload=coalesce(p_payload,'{}'::jsonb),
      updated_at=now()
    where id=v_payment.id;

    if v_payment.order_type='verification_plus' then
      update public.verification_plus_subscriptions set
        status=case when p_result_code=1032 then 'cancelled' else 'failed' end,
        updated_at=now()
      where payment_transaction_id=v_payment.id and status='pending';
    end if;
    return jsonb_build_object('status',case when p_result_code=1032 then 'cancelled' else 'failed' end);
  end if;

  if p_amount is null
     or p_receipt is distinct from p_checkout_request_id
     or round(p_amount,2)<>round(v_payment.amount_kes,2)
     or v_payment.currency<>'KES' then
    return jsonb_build_object('status','rejected','reason','provider_reference_amount_or_currency_mismatch');
  end if;

  if v_payment.order_type='digital_product' then
    begin
      v_product_id := (v_payment.metadata->>'digital_product_id')::uuid;
    exception when others then
      return jsonb_build_object('status','rejected','reason','invalid_digital_product_reference');
    end;

    select * into v_product from public.digital_products
    where id=v_product_id and status='published' for update;
    if not found
       or v_product.currency<>'KES'
       or round(v_product.price_kes,2)<>round(v_payment.amount_kes,2)
       or round(coalesce(nullif(v_payment.metadata->>'digital_product_price_kes','')::numeric,-1),2)<>round(v_payment.amount_kes,2) then
      return jsonb_build_object('status','rejected','reason','digital_product_price_or_availability_mismatch');
    end if;

    select * into v_purchase from public.digital_product_purchases
    where student_id=v_payment.payer_id and product_id=v_product.id for update;
    if found and v_purchase.status='granted' and v_purchase.source<>'free' then
      return jsonb_build_object('status','rejected','reason','digital_product_already_purchased');
    end if;

    update public.payment_transactions set
      status='succeeded',provider_receipt=p_checkout_request_id,paid_at=now(),
      provider_payload=coalesce(p_payload,'{}'::jsonb),
      revenue_stream_key='digital_learning_marketplace',updated_at=now()
    where id=v_payment.id;

    insert into public.digital_product_purchases(
      product_id,student_id,payment_transaction_id,amount_kes,currency,source,status
    ) values (
      v_product.id,v_payment.payer_id,v_payment.id,v_payment.amount_kes,'KES','xdigitex','granted'
    )
    on conflict(student_id,product_id) do update
      set payment_transaction_id=excluded.payment_transaction_id,
          amount_kes=excluded.amount_kes,currency='KES',source='xdigitex',
          status='granted',purchased_at=now()
      where public.digital_product_purchases.source='free';

    perform private.post_payment_to_financial_ledger(
      v_payment.id,'digital_learning_marketplace','academy_other_revenue',
      v_payment.amount_kes,v_payment.amount_kes,0,v_payment.payer_id,null,null,
      jsonb_build_object('digital_product_id',v_product.id,'digital_product_title',v_product.title,'provider','xdigitex')
    );

    return jsonb_build_object('status','succeeded','payment_id',v_payment.id,'order_type','digital_product');
  end if;

  select * into v_subscription from public.verification_plus_subscriptions
  where payment_transaction_id=v_payment.id for update;
  if not found or v_subscription.status<>'pending' then
    return jsonb_build_object('status','rejected','reason','verified_plus_subscription_not_pending');
  end if;

  v_subject_type:=v_payment.metadata->>'subject_type';
  v_plan_key:=v_payment.metadata->>'plan_key';
  v_profile_id:=nullif(v_payment.metadata->>'subject_profile_id','')::uuid;
  v_institution_id:=nullif(v_payment.metadata->>'subject_institution_id','')::uuid;

  if v_subject_type not in ('profile','institution')
    or (v_subject_type='profile' and (
      v_profile_id is null or v_institution_id is not null
      or v_payment.payer_id is distinct from v_profile_id or v_payment.institution_id is not null
    ))
    or (v_subject_type='institution' and (
      v_institution_id is null or v_profile_id is not null
      or v_payment.institution_id is distinct from v_institution_id
      or not exists(select 1 from public.institutions i
        where i.id=v_institution_id and (
          i.created_by=v_payment.payer_id
          or exists(select 1 from public.institution_members m
            where m.institution_id=i.id and m.profile_id=v_payment.payer_id
              and m.member_role='owner' and m.status='active')
        ))
    ))
    or v_subscription.subject_type is distinct from v_subject_type
    or v_subscription.subject_profile_id is distinct from v_profile_id
    or v_subscription.subject_institution_id is distinct from v_institution_id
    or v_subscription.plan_key is distinct from v_plan_key
    or round(v_subscription.amount_kes,2)<>round(v_payment.amount_kes,2)
    or round(coalesce(nullif(v_payment.metadata->>'plan_amount_kes','')::numeric,0),2)<>round(v_payment.amount_kes,2) then
    return jsonb_build_object('status','rejected','reason','invalid_verified_plus_order');
  end if;

  select * into v_plan from public.verification_plus_plans
  where plan_key=v_plan_key and enabled=true;
  if not found or v_plan.currency<>'KES'
     or round(v_plan.amount_kes,2)<>round(v_payment.amount_kes,2) then
    return jsonb_build_object('status','rejected','reason','verified_plus_plan_unavailable_or_price_changed');
  end if;

  if v_plan.billing_interval='month' then v_period:=interval '1 month';
  elsif v_plan.billing_interval='year' then v_period:=interval '1 year';
  else return jsonb_build_object('status','rejected','reason','invalid_verified_plus_billing_interval');
  end if;

  if v_subject_type='profile' then
    if not exists(
      select 1 from public.verification_records r
      join public.profiles p on p.id=r.subject_profile_id
      where r.subject_profile_id=v_profile_id and r.status='verified'
        and r.internally_assigned=false and r.expires_at>now()
        and p.account_status='active' and p.role::text in ('instructor','student')
    ) then
      return jsonb_build_object('status','rejected','reason','basic_verification_not_active');
    end if;
  else
    if not exists(
      select 1 from public.verification_records r
      where r.subject_institution_id=v_institution_id and r.status='verified'
        and r.internally_assigned=false and r.expires_at>now()
    ) then
      return jsonb_build_object('status','rejected','reason','basic_verification_not_active');
    end if;
  end if;

  v_end:=v_start+v_period;
  update public.payment_transactions set
    status='succeeded',provider_receipt=p_checkout_request_id,paid_at=now(),
    provider_payload=coalesce(p_payload,'{}'::jsonb),updated_at=now()
  where id=v_payment.id;

  update public.verification_plus_subscriptions set status='expired',updated_at=now()
  where status='active' and (
    (v_profile_id is not null and subject_profile_id=v_profile_id)
    or (v_institution_id is not null and subject_institution_id=v_institution_id)
  ) and id<>v_subscription.id;

  update public.verification_plus_subscriptions set
    status='active',current_period_start=v_start,current_period_end=v_end,
    cancelled_at=null,updated_at=now()
  where id=v_subscription.id;

  update public.verification_entitlements set status='expired',updated_at=now()
  where source='plus' and benefit_code='verified_plus' and status='active'
    and (
      (v_profile_id is not null and subject_profile_id=v_profile_id)
      or (v_institution_id is not null and subject_institution_id=v_institution_id)
    );

  insert into public.verification_entitlements(
    subject_type,subject_profile_id,subject_institution_id,benefit_code,
    source,status,starts_at,ends_at
  ) values(
    v_subject_type,v_profile_id,v_institution_id,'verified_plus',
    'plus','active',v_start,v_end
  );

  return jsonb_build_object(
    'status','succeeded','payment_id',v_payment.id,
    'subscription_id',v_subscription.id,'ends_at',v_end
  );
end;
$function$;

revoke all on function private.process_xdigitex_extended_payment(text,integer,text,numeric,text,jsonb)
  from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.process_xdigitex_extended_payment(text,integer,text,numeric,text,jsonb)
  to service_role;

create or replace function public.process_xdigitex_extended_payment(
  p_checkout_request_id text,
  p_result_code integer,
  p_result_desc text,
  p_amount numeric,
  p_receipt text,
  p_payload jsonb
) returns jsonb
language sql
security invoker
set search_path = pg_catalog, private
as $wrapper$
  select private.process_xdigitex_extended_payment(
    p_checkout_request_id,p_result_code,p_result_desc,p_amount,p_receipt,p_payload
  );
$wrapper$;

revoke all on function public.process_xdigitex_extended_payment(text,integer,text,numeric,text,jsonb)
  from public,anon,authenticated;
grant execute on function public.process_xdigitex_extended_payment(text,integer,text,numeric,text,jsonb)
  to service_role;
