-- Executes the actual production course settlement handler against isolated synthetic rows.
do $test$
declare
  v_result jsonb;
  v_payment_id uuid := '10000000-0000-4000-8000-000000000001';
  v_course_id uuid := '20000000-0000-4000-8000-000000000001';
  v_enrollment_id uuid := '30000000-0000-4000-8000-000000000001';
  v_student_id uuid := '40000000-0000-4000-8000-000000000001';
  v_instructor_id uuid := '50000000-0000-4000-8000-000000000001';
  v_status text;
  v_academy numeric;
  v_instructor numeric;
  v_count integer;
begin
  insert into public.profiles(id) values(v_student_id),(v_instructor_id);
  insert into public.courses(id,instructor_id) values(v_course_id,v_instructor_id);
  insert into public.enrollments(id,course_id,student_id,status)
  values(v_enrollment_id,v_course_id,v_student_id,'pending');
  insert into public.payment_transactions(
    id,provider,provider_checkout_id,order_type,status,amount_kes,payer_id,course_id,enrollment_id,metadata
  ) values(
    v_payment_id,'mpesa','settlement-course-checkout','course','pending',1500,
    v_student_id,v_course_id,v_enrollment_id,'{"phone_number":"254700000001"}'::jsonb
  );

  -- Wrong amount must be rejected without activating enrolment or payment.
  v_result := private.process_mpesa_stk_callback(
    'settlement-course-checkout',0,'Success',1499,'TEST-AMOUNT-1','254700000001','{}'::jsonb
  );
  if v_result->>'status' <> 'rejected' then raise exception 'Wrong amount was not rejected: %',v_result; end if;
  select status into v_status from public.payment_transactions where id=v_payment_id;
  if v_status <> 'pending' then raise exception 'Wrong amount changed payment state to %',v_status; end if;

  -- Missing receipt must be rejected.
  v_result := private.process_mpesa_stk_callback(
    'settlement-course-checkout',0,'Success',1500,null,'254700000001','{}'::jsonb
  );
  if v_result->>'status' <> 'rejected' then raise exception 'Missing receipt was not rejected: %',v_result; end if;

  -- Mismatched payer phone must be rejected.
  v_result := private.process_mpesa_stk_callback(
    'settlement-course-checkout',0,'Success',1500,'TEST-PHONE-1','254700000099','{}'::jsonb
  );
  if v_result->>'status' <> 'rejected' then raise exception 'Mismatched phone was not rejected: %',v_result; end if;

  -- A valid callback settles the payment and activates the matching enrolment.
  v_result := private.process_mpesa_stk_callback(
    'settlement-course-checkout',0,'Success',1500,'TEST-COURSE-RCPT','254700000001','{"synthetic":true}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then raise exception 'Valid course callback failed: %',v_result; end if;
  select status into v_status from public.payment_transactions where id=v_payment_id;
  if v_status <> 'succeeded' then raise exception 'Payment did not become succeeded: %',v_status; end if;
  select status into v_status from public.enrollments where id=v_enrollment_id;
  if v_status <> 'active' then raise exception 'Course enrolment was not activated: %',v_status; end if;

  select platform_amount_kes,instructor_amount_kes into v_academy,v_instructor
  from public.instructor_ledger_entries where payment_transaction_id=v_payment_id;
  if v_academy <> 450 or v_instructor <> 1050 then
    raise exception 'Expected approved 30/70 split (450/1050), got %/%',v_academy,v_instructor;
  end if;

  -- Repeated success callback must be idempotent: no second ledger or financial post.
  v_result := private.process_mpesa_stk_callback(
    'settlement-course-checkout',0,'Success',1500,'TEST-COURSE-RCPT','254700000001','{"synthetic":true}'::jsonb
  );
  if v_result->>'status' <> 'duplicate' then raise exception 'Repeated callback was not classified duplicate: %',v_result; end if;
  select count(*) into v_count from public.instructor_ledger_entries where payment_transaction_id=v_payment_id;
  if v_count <> 1 then raise exception 'Duplicate callback created % instructor ledger rows',v_count; end if;
  select count(*) into v_count from public.financial_ledger_entries where payment_transaction_id=v_payment_id;
  if v_count <> 3 then raise exception 'Expected three balanced journal rows, found %',v_count; end if;
  if (select coalesce(sum(debit_kes),0) from public.financial_ledger_entries where payment_transaction_id=v_payment_id)
     <> (select coalesce(sum(credit_kes),0) from public.financial_ledger_entries where payment_transaction_id=v_payment_id) then
    raise exception 'Course payment financial journal is not balanced';
  end if;


  -- Membership callback activates a monthly/annual membership record.
  insert into public.payment_transactions(
    id,provider,provider_checkout_id,order_type,status,amount_kes,payer_id,metadata
  ) values (
    '10000000-0000-4000-8000-000000000004','mpesa','settlement-membership-checkout',
    'membership','pending',999,v_student_id,'{"phone_number":"254700000001","plan_key":"premium_monthly"}'::jsonb
  );
  v_result := private.process_mpesa_stk_callback(
    'settlement-membership-checkout',0,'Success',999,'TEST-MEMBERSHIP-RCPT',
    '254700000001','{"synthetic":true}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then raise exception 'Membership settlement failed: %',v_result; end if;
  if not exists(select 1 from public.student_memberships where student_id=v_student_id and plan_key='premium_monthly' and status='active') then
    raise exception 'Membership callback did not activate membership';
  end if;

  -- Assessment callback grants access only for a published paid quiz and enrolled learner.
  insert into public.quizzes(id,status,is_paid,pricing_key,course_id)
  values('60000000-0000-4000-8000-000000000001','published',true,'assessment_standard',v_course_id);
  insert into public.payment_transactions(
    id,provider,provider_checkout_id,order_type,status,amount_kes,payer_id,metadata
  ) values (
    '10000000-0000-4000-8000-000000000005','mpesa','settlement-assessment-checkout',
    'assessment','pending',500,v_student_id,
    '{"phone_number":"254700000001","price_key":"assessment_standard","quiz_id":"60000000-0000-4000-8000-000000000001"}'::jsonb
  );
  v_result := private.process_mpesa_stk_callback(
    'settlement-assessment-checkout',0,'Success',500,'TEST-ASSESSMENT-RCPT',
    '254700000001','{"synthetic":true}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then raise exception 'Assessment settlement failed: %',v_result; end if;
  if not exists(select 1 from public.assessment_access_grants where payment_transaction_id='10000000-0000-4000-8000-000000000005') then
    raise exception 'Assessment callback did not grant assessment access';
  end if;

  -- Certificate payment issues one certificate only after course completion.
  insert into public.enrollments(id,course_id,student_id,status)
  values('30000000-0000-4000-8000-000000000002',v_course_id,v_student_id,'completed');
  insert into public.payment_transactions(
    id,provider,provider_checkout_id,order_type,status,amount_kes,payer_id,metadata
  ) values (
    '10000000-0000-4000-8000-000000000006','mpesa','settlement-certificate-checkout',
    'certificate','pending',800,v_student_id,
    '{"phone_number":"254700000001","price_key":"certificate_completion","enrollment_id":"30000000-0000-4000-8000-000000000002"}'::jsonb
  );
  v_result := private.process_mpesa_stk_callback(
    'settlement-certificate-checkout',0,'Success',800,'TEST-CERTIFICATE-RCPT',
    '254700000001','{"synthetic":true}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then raise exception 'Certificate settlement failed: %',v_result; end if;
  if (select count(*) from public.certificates where enrollment_id='30000000-0000-4000-8000-000000000002') <> 1 then
    raise exception 'Certificate callback did not issue exactly one certificate';
  end if;

  -- Certificate replacement records the old verification identity and completes its request.
  insert into public.certificates(
    id,enrollment_id,student_id,course_id,certificate_number,verification_code,status,verification_data
  ) values (
    '70000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002',
    v_student_id,v_course_id,'SSA-OLD-0001','OLD-VERIFY-0001','active','{"verification_status":"verified"}'::jsonb
  );
  insert into public.certificate_replacement_requests(
    id,student_id,status,certificate_id
  ) values (
    '80000000-0000-4000-8000-000000000001',v_student_id,'requested',
    '70000000-0000-4000-8000-000000000002'
  );
  insert into public.payment_transactions(
    id,provider,provider_checkout_id,order_type,status,amount_kes,payer_id,metadata
  ) values (
    '10000000-0000-4000-8000-000000000007','mpesa','settlement-replacement-checkout',
    'certificate_replacement','pending',1200,v_student_id,
    '{"phone_number":"254700000001","price_key":"certificate_replacement","replacement_request_id":"80000000-0000-4000-8000-000000000001"}'::jsonb
  );
  v_result := private.process_mpesa_stk_callback(
    'settlement-replacement-checkout',0,'Success',1200,'TEST-REPLACEMENT-RCPT',
    '254700000001','{"synthetic":true}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then raise exception 'Certificate replacement settlement failed: %',v_result; end if;
  if (select status from public.certificate_replacement_requests where id='80000000-0000-4000-8000-000000000001') <> 'completed'
     or (select count(*) from public.certificate_verification_history where certificate_id='70000000-0000-4000-8000-000000000002') <> 1
     or (select replacement_count from public.certificates where id='70000000-0000-4000-8000-000000000002') <> 1 then
    raise exception 'Certificate replacement history or request state was not updated correctly';
  end if;


  -- Institution subscription payment settles the invoice and activates billing.
  insert into public.institutions(id,billing_status)
  values('90000000-0000-4000-8000-000000000001','past_due');
  insert into public.institution_members(institution_id,profile_id,status,member_role)
  values(
    '90000000-0000-4000-8000-000000000001',v_student_id,'active','owner'
  );
  insert into public.institution_invoices(
    id,status,institution_id,total_kes,period_start,period_end
  ) values (
    '91000000-0000-4000-8000-000000000001','issued',
    '90000000-0000-4000-8000-000000000001',2500,
    current_date,current_date+interval '1 month'
  );
  insert into public.institution_invoice_items(
    invoice_id,price_key,price_amount_snapshot_kes,unit_amount_kes
  ) values (
    '91000000-0000-4000-8000-000000000001',
    'institution_monthly_subscription',2500,2500
  );
  insert into public.payment_transactions(
    id,provider,provider_checkout_id,order_type,status,amount_kes,payer_id,institution_id,metadata
  ) values (
    '10000000-0000-4000-8000-000000000008','mpesa',
    'settlement-institution-subscription-checkout','subscription','pending',2500,
    v_student_id,'90000000-0000-4000-8000-000000000001',
    jsonb_build_object(
      'phone_number','254700000001',
      'invoice_id','91000000-0000-4000-8000-000000000001'
    )
  );
  v_result := private.process_mpesa_stk_callback(
    'settlement-institution-subscription-checkout',0,'Success',2500,
    'TEST-INSTITUTION-SUBSCRIPTION-RCPT','254700000001','{"synthetic":true}'::jsonb
  );
  if v_result->>'status' <> 'succeeded' then
    raise exception 'Institution subscription settlement failed: %',v_result;
  end if;
  if (select status from public.payment_transactions where id='10000000-0000-4000-8000-000000000008') <> 'succeeded'
     or (select status from public.institution_invoices where id='91000000-0000-4000-8000-000000000001') <> 'paid'
     or (select billing_status from public.institutions where id='90000000-0000-4000-8000-000000000001') <> 'current'
     or (select billing_cycle from public.institutions where id='90000000-0000-4000-8000-000000000001') <> 'monthly'
     or not exists (
       select 1 from public.institution_subscriptions
       where institution_id='90000000-0000-4000-8000-000000000001'
         and price_key='institution_monthly_subscription'
         and status='current'
         and last_payment_transaction_id='10000000-0000-4000-8000-000000000008'
     )
     or (select count(*) from public.institution_billing_payments
         where payment_transaction_id='10000000-0000-4000-8000-000000000008'
           and status='succeeded') <> 1 then
    raise exception 'Institution subscription settlement did not complete all billing state transitions';
  end if;
  v_result := private.process_mpesa_stk_callback(
    'settlement-institution-subscription-checkout',0,'Success',2500,
    'TEST-INSTITUTION-SUBSCRIPTION-RCPT','254700000001','{"synthetic":true}'::jsonb
  );
  if v_result->>'status' <> 'duplicate' then
    raise exception 'Repeated institution subscription callback was not classified duplicate: %',v_result;
  end if;
  if (select count(*) from public.institution_billing_payments
      where payment_transaction_id='10000000-0000-4000-8000-000000000008') <> 1 then
    raise exception 'Repeated institution callback duplicated billing payment';
  end if;

  -- Non-success result codes transition only an open payment to failed/cancelled.
  insert into public.payment_transactions(id,provider,provider_checkout_id,order_type,status,amount_kes,payer_id,metadata)
  values('10000000-0000-4000-8000-000000000002','mpesa','settlement-failed-checkout','course','pending',1500,v_student_id,'{"phone_number":"254700000001"}'::jsonb);
  v_result := private.process_mpesa_stk_callback(
    'settlement-failed-checkout',1032,'Cancelled',null,null,null,'{}'::jsonb
  );
  if v_result->>'status' <> 'cancelled' then raise exception 'Cancellation result not mapped correctly: %',v_result; end if;
  select status into v_status from public.payment_transactions where provider_checkout_id='settlement-failed-checkout';
  if v_status <> 'cancelled' then raise exception 'Cancelled payment has unexpected state: %',v_status; end if;

  insert into public.payment_transactions(id,provider,provider_checkout_id,order_type,status,amount_kes,payer_id,metadata)
  values('10000000-0000-4000-8000-000000000003','mpesa','settlement-error-checkout','course','pending',1500,v_student_id,'{"phone_number":"254700000001"}'::jsonb);
  v_result := private.process_mpesa_stk_callback(
    'settlement-error-checkout',1,'Failed',null,null,null,'{}'::jsonb
  );
  if v_result->>'status' <> 'failed' then raise exception 'Failure result not mapped correctly: %',v_result; end if;
  select status into v_status from public.payment_transactions where provider_checkout_id='settlement-error-checkout';
  if v_status <> 'failed' then raise exception 'Failed payment has unexpected state: %',v_status; end if;

  -- The production journal routine must balance every posted payment and never post an unbalanced transaction.
  if exists (
    select payment_transaction_id
    from public.financial_ledger_entries
    group by payment_transaction_id
    having round(sum(debit_kes),2) <> round(sum(credit_kes),2)
       or sum(debit_kes) <= 0
       or sum(credit_kes) <= 0
  ) then
    raise exception 'One or more financial journal transactions are not balanced';
  end if;
  if (select count(*) from public.financial_ledger_entries where account_code='payment_clearing')
     <> (select count(distinct payment_transaction_id) from public.financial_ledger_entries) then
    raise exception 'Each posted payment must have exactly one payment-clearing debit';
  end if;
end;
$test$;
