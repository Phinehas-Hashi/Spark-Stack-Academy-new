-- Exercises the real dispatcher and callback inbox migrations against synthetic data.
-- Settlement handlers are stubs: this verifies routing, durable receipt, and replay,
-- not course/product entitlement or financial-ledger settlement behavior.
do $$
declare
  v_result jsonb;
  v_count integer;
  v_status text;
begin
  insert into public.payment_transactions(provider, provider_checkout_id, order_type)
  values
    ('mpesa', 'test-course-checkout', 'course'),
    ('mpesa', 'test-digital-checkout', 'digital_product'),
    ('mpesa', 'test-verified-checkout', 'verification_plus');

  v_result := public.process_mpesa_callback_dispatch(
    'test-course-checkout', 0, 'Success', 100.00, 'TEST-RCPT-1',
    '254700000001', '{"test":"course"}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then
    raise exception 'General course handler was not accepted: %', v_result;
  end if;

  v_result := public.process_mpesa_callback_dispatch(
    'test-digital-checkout', 0, 'Success', 200.00, 'TEST-RCPT-2',
    '254700000002', '{"test":"digital"}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then
    raise exception 'Digital-product handler was not accepted: %', v_result;
  end if;

  v_result := public.process_mpesa_callback_dispatch(
    'test-verified-checkout', 0, 'Success', 300.00, 'TEST-RCPT-3',
    '254700000003', '{"test":"verified"}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then
    raise exception 'Verified Plus handler was not accepted: %', v_result;
  end if;

  if not exists (select 1 from public.test_settlement_calls where checkout_request_id = 'test-course-checkout' and handler = 'general')
     or not exists (select 1 from public.test_settlement_calls where checkout_request_id = 'test-digital-checkout' and handler = 'digital_product')
     or not exists (select 1 from public.test_settlement_calls where checkout_request_id = 'test-verified-checkout' and handler = 'verification_plus') then
    raise exception 'Dispatcher routed one or more order types to the wrong settlement handler';
  end if;

  -- The real digital-product handler must settle payment and grant exactly one purchase.
  insert into public.profiles(id)
  values ('60000000-0000-4000-8000-000000000001');
  insert into public.digital_products(id,title,currency)
  values ('70000000-0000-4000-8000-000000000001','Synthetic Test Guide','KES');
  insert into public.payment_transactions(
    provider,provider_checkout_id,order_type,status,amount_kes,payer_id,metadata
  ) values (
    'mpesa','test-real-digital-checkout','digital_product','pending',200,
    '60000000-0000-4000-8000-000000000001',
    '{"phone_number":"254700000002","digital_product_id":"70000000-0000-4000-8000-000000000001","digital_product_price_kes":"200"}'::jsonb
  );

  if not exists (
    select 1
    from public.payment_transactions pt
    where pt.provider='mpesa'
      and pt.provider_checkout_id='test-real-digital-checkout'
      and pt.order_type='digital_product'
      and pt.status in ('initiated','pending')
      and pt.amount_kes=200
      and pt.metadata->>'phone_number'='254700000002'
      and pt.metadata->>'digital_product_id'='70000000-0000-4000-8000-000000000001'
      and pt.metadata->>'digital_product_price_kes'='200'
  ) then
    raise exception 'Digital-product fixture row does not satisfy expected settlement inputs';
  end if;
  if exists (
    select 1 from public.payment_transactions
    where provider_receipt='TEST-DIGITAL-REAL'
  ) then
    raise exception 'Digital-product test receipt is already assigned to another payment';
  end if;
  raise notice 'Digital-product preflight: checkout row, pending status, amount, phone, product reference, price metadata, and receipt uniqueness are valid';

  v_result := public.process_mpesa_callback_dispatch(
    'test-real-digital-checkout',0,'Success',200,'TEST-DIGITAL-REAL',
    '254700000002','{"test":"digital-real"}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then
    raise exception 'Real digital-product settlement failed: %',v_result;
  end if;
  if not exists (
    select 1 from public.digital_product_purchases
    where product_id='70000000-0000-4000-8000-000000000001'
      and student_id='60000000-0000-4000-8000-000000000001'
      and source='mpesa' and status='granted'
  ) then
    raise exception 'Successful digital-product callback did not grant purchase entitlement';
  end if;
  select count(*) into v_count from public.digital_product_purchases
  where payment_transaction_id=(select id from public.payment_transactions where provider_checkout_id='test-real-digital-checkout');
  if v_count <> 1 then raise exception 'Expected one digital-product entitlement, found %',v_count; end if;


  -- Real Verified Plus handler activates a pending subscription and entitlement only for an active Basic Verified profile.
  insert into public.verification_plus_plans(plan_key) values('verified_plus_monthly');
  insert into public.profiles(id,account_status,role)
  values('60000000-0000-4000-8000-000000000002','active','student');
  insert into public.verification_records(subject_profile_id,status,internally_assigned,expires_at)
  values('60000000-0000-4000-8000-000000000002','verified',false,now()+interval '30 days');
  insert into public.payment_transactions(
    provider,provider_checkout_id,order_type,status,amount_kes,currency,payer_id,metadata
  ) values (
    'mpesa','test-real-verified-plus-checkout','verification_plus','pending',350,'KES',
    '60000000-0000-4000-8000-000000000002',
    '{"phone_number":"254700000003","subject_type":"profile","subject_profile_id":"60000000-0000-4000-8000-000000000002","plan_key":"verified_plus_monthly","billing_interval":"month","plan_amount_kes":"350"}'::jsonb
  );
  insert into public.verification_plus_subscriptions(
    payment_transaction_id,status,subject_type,subject_profile_id,plan_key,amount_kes,currency
  ) values (
    (select id from public.payment_transactions where provider_checkout_id='test-real-verified-plus-checkout'),
    'pending','profile','60000000-0000-4000-8000-000000000002','verified_plus_monthly',350,'KES'
  );
  v_result := public.process_mpesa_callback_dispatch(
    'test-real-verified-plus-checkout',0,'Success',350,'TEST-VERIFIED-PLUS-RCPT',
    '254700000003','{"test":"verified-plus-real"}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then
    raise exception 'Real Verified Plus settlement failed: %',v_result;
  end if;
  if not exists (
    select 1 from public.verification_plus_subscriptions
    where payment_transaction_id=(select id from public.payment_transactions where provider_checkout_id='test-real-verified-plus-checkout')
      and status='active'
  ) then raise exception 'Verified Plus subscription was not activated'; end if;
  if not exists (
    select 1 from public.verification_entitlements
    where subject_profile_id='60000000-0000-4000-8000-000000000002'
      and benefit_code='verified_plus' and source='plus' and status='active'
  ) then raise exception 'Verified Plus entitlement was not created'; end if;

  -- An early callback must be durably retained when its checkout row is not yet present.
  v_result := public.process_mpesa_callback_dispatch(
    'test-early-checkout', 0, 'Success', 400.00, 'TEST-RCPT-4',
    '254700000004', '{"test":"early"}'::jsonb
  );
  if v_result->>'status' <> 'not_found' or v_result->>'durable' <> 'true' then
    raise exception 'Unknown checkout callback was not durably retained: %', v_result;
  end if;

  select count(*) into v_count
  from public.mpesa_callback_inbox
  where checkout_request_id = 'test-early-checkout'
    and processing_status = 'waiting_for_payment';
  if v_count <> 1 then
    raise exception 'Expected exactly one waiting inbox event, found %', v_count;
  end if;

  -- Once the payment reference exists, replay must route and mark the inbox event processed.
  insert into public.payment_transactions(provider, provider_checkout_id, order_type)
  values ('mpesa', 'test-early-checkout', 'course');

  v_result := public.replay_mpesa_callback_inbox('test-early-checkout');
  if (v_result->>'processed')::integer <> 1 or (v_result->>'waiting')::integer <> 0 then
    raise exception 'Callback inbox replay did not process the early event: %', v_result;
  end if;

  select processing_status into v_status
  from public.mpesa_callback_inbox
  where checkout_request_id = 'test-early-checkout';
  if v_status <> 'processed' then
    raise exception 'Replayed callback inbox event has unexpected status: %', v_status;
  end if;

  -- Re-delivery of the same callback must not create another inbox event.
  perform public.process_mpesa_callback_dispatch(
    'test-course-checkout', 0, 'Success', 100.00, 'TEST-RCPT-1',
    '254700000001', '{"test":"course"}'::jsonb
  );
  select count(*) into v_count
  from public.mpesa_callback_inbox
  where checkout_request_id = 'test-course-checkout';
  if v_count <> 1 then
    raise exception 'Duplicate callback delivery created multiple inbox events';
  end if;

  -- Invalid references are rejected before a durable inbox event is created.
  v_result := public.process_mpesa_callback_dispatch(
    ' ', 0, 'Invalid', null, null, null, '{}'::jsonb
  );
  if v_result->>'status' <> 'rejected' then
    raise exception 'Invalid callback reference was not rejected: %', v_result;
  end if;

  if not (select relrowsecurity from pg_class where oid = 'public.mpesa_callback_inbox'::regclass) then
    raise exception 'Callback inbox row-level security is not enabled';
  end if;
end;
$$;
