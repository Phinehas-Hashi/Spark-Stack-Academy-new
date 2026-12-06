-- Executes the actual production course settlement handler against isolated synthetic rows.
do $$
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
  select count(*) into v_count from public.test_financial_posts where payment_transaction_id=v_payment_id;
  if v_count <> 1 then raise exception 'Duplicate callback created % financial postings',v_count; end if;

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
end;
$$;
