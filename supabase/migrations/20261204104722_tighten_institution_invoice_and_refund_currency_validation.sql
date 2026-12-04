CREATE OR REPLACE FUNCTION private.process_mpesa_stk_callback(p_checkout_request_id text, p_result_code integer, p_result_desc text, p_amount numeric, p_receipt text, p_phone text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
 v_payment public.payment_transactions%rowtype; v_course public.courses%rowtype;
 v_quiz public.quizzes%rowtype; v_enrollment public.enrollments%rowtype;
 v_rate numeric(7,6):=0.25; v_platform numeric(12,2); v_instructor numeric(12,2);
 v_phone text; v_plan_key text; v_duration interval; v_price_key text; v_certificate_number text; v_invoice public.institution_invoices%rowtype; v_subscription_price text; v_paid numeric(12,2); v_institution_id uuid; v_cycle text; v_subscription_amount numeric(12,2);
begin
 select * into v_payment from public.payment_transactions
 where provider='mpesa' and provider_checkout_id=p_checkout_request_id for update;
 if not found then return jsonb_build_object('status','unknown'); end if;
 if v_payment.status='succeeded' then return jsonb_build_object('status','duplicate'); end if;
 if v_payment.status not in ('initiated','pending') then return jsonb_build_object('status','ignored'); end if;
 if p_result_code is distinct from 0 then
   update public.payment_transactions set status=case when p_result_code=1032 then 'cancelled' else 'failed' end,
    failure_code=p_result_code::text,provider_payload=coalesce(p_payload,'{}'::jsonb),updated_at=now()
   where id=v_payment.id;
   return jsonb_build_object('status',case when p_result_code=1032 then 'cancelled' else 'failed' end);
 end if;
 v_phone:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
 if p_amount is null or p_receipt is null or length(trim(p_receipt))=0 or v_phone=''
  or round(p_amount,2)<>round(v_payment.amount_kes,2)
  or v_phone<>regexp_replace(coalesce(v_payment.metadata->>'phone_number',''),'[^0-9]','','g')
  or exists(select 1 from public.payment_transactions where provider_receipt=p_receipt and id<>v_payment.id) then
  return jsonb_build_object('status','rejected','reason','callback_validation_failed');
 end if;
 if v_payment.order_type='course' then
  if v_payment.course_id is null or v_payment.enrollment_id is null then return jsonb_build_object('status','rejected','reason','missing_course_or_enrollment'); end if;
  select * into v_course from public.courses where id=v_payment.course_id for update;
  if not found or v_course.institution_id is not null then return jsonb_build_object('status','rejected','reason','course_not_settleable'); end if;
  select coalesce(nullif(value->>'rate','')::numeric,0.25) into v_rate from public.commercial_settings where setting_key='marketplace_commission';
  v_rate:=coalesce(v_rate,0.25); if v_rate<0 or v_rate>1 then raise exception 'Marketplace commission outside permitted range'; end if;
  v_platform:=round(v_payment.amount_kes*v_rate,2); v_instructor:=v_payment.amount_kes-v_platform;
  update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),revenue_stream_key='individual_course_sales',commission_rate_snapshot=v_rate,updated_at=now() where id=v_payment.id;
  update public.enrollments set status='active',enrolled_at=coalesce(enrolled_at,now()) where id=v_payment.enrollment_id and course_id=v_payment.course_id and student_id=v_payment.payer_id;
  if not found then raise exception 'Matching pending enrolment not found'; end if;
  insert into public.instructor_ledger_entries(instructor_id,payment_transaction_id,gross_amount_kes,platform_amount_kes,instructor_amount_kes,commission_rate,currency,original_gross_amount,exchange_rate_kes)
  values(v_course.instructor_id,v_payment.id,v_payment.amount_kes,v_platform,v_instructor,v_rate,'KES',v_payment.amount_kes,1) on conflict(payment_transaction_id) do nothing;
  perform private.post_payment_to_financial_ledger(v_payment.id,'individual_course_sales','academy_course_revenue',v_payment.amount_kes,v_platform,v_instructor,v_payment.payer_id,v_course.instructor_id,null,jsonb_build_object('course_id',v_course.id,'commission_rate',v_rate));
 elsif v_payment.order_type='membership' then
  v_plan_key:=v_payment.metadata->>'plan_key';
  if v_plan_key not in ('premium_monthly','premium_annual') then return jsonb_build_object('status','rejected','reason','invalid_membership_order'); end if;
  v_duration:=case when v_plan_key='premium_annual' then interval '1 year' else interval '1 month' end;
  update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),revenue_stream_key='premium_learner_memberships',updated_at=now() where id=v_payment.id;
  insert into public.student_memberships(student_id,plan_key,status,starts_at,ends_at,current_payment_transaction_id)
  values(v_payment.payer_id,v_plan_key,'active',now(),now()+v_duration,v_payment.id)
  on conflict(student_id) do update set plan_key=excluded.plan_key,status='active',
   starts_at=case when public.student_memberships.status='active' and public.student_memberships.ends_at>now() then public.student_memberships.starts_at else now() end,
   ends_at=greatest(public.student_memberships.ends_at,now())+v_duration,current_payment_transaction_id=excluded.current_payment_transaction_id,updated_at=now();
  perform private.post_payment_to_financial_ledger(v_payment.id,'premium_learner_memberships','academy_membership_revenue',v_payment.amount_kes,v_payment.amount_kes,0,v_payment.payer_id,null,null,jsonb_build_object('plan_key',v_plan_key));
 elsif v_payment.order_type='assessment' then
  v_price_key:=v_payment.metadata->>'price_key';
  if v_price_key not in ('assessment_standard','examination_proctored') then return jsonb_build_object('status','rejected','reason','invalid_assessment_price_key'); end if;
  select * into v_quiz from public.quizzes where id=(v_payment.metadata->>'quiz_id')::uuid and status='published' and is_paid=true and pricing_key=v_price_key for update;
  if not found then return jsonb_build_object('status','rejected','reason','assessment_unavailable'); end if;
  if not exists(select 1 from public.enrollments where student_id=v_payment.payer_id and course_id=v_quiz.course_id and status in ('active','completed')) then
    return jsonb_build_object('status','rejected','reason','course_enrolment_required');
  end if;
  update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),revenue_stream_key='assessments_examinations',updated_at=now() where id=v_payment.id;
  insert into public.assessment_access_grants(quiz_id,student_id,payment_transaction_id,price_key)
  values(v_quiz.id,v_payment.payer_id,v_payment.id,v_price_key) on conflict(payment_transaction_id) do nothing;
  perform private.post_payment_to_financial_ledger(v_payment.id,'assessments_examinations','academy_other_revenue',v_payment.amount_kes,v_payment.amount_kes,0,v_payment.payer_id,null,null,jsonb_build_object('quiz_id',v_quiz.id,'price_key',v_price_key));
 elsif v_payment.order_type='certificate' then
  v_price_key:=v_payment.metadata->>'price_key';
  if v_price_key<>'certificate_completion' then return jsonb_build_object('status','rejected','reason','invalid_certificate_price_key'); end if;
  select * into v_enrollment from public.enrollments where id=(v_payment.metadata->>'enrollment_id')::uuid and student_id=v_payment.payer_id and status='completed' for update;
  if not found then return jsonb_build_object('status','rejected','reason','course_completion_required'); end if;
  if exists(select 1 from public.certificates where enrollment_id=v_enrollment.id) then return jsonb_build_object('status','rejected','reason','certificate_already_issued'); end if;
  v_certificate_number:='SSA-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),revenue_stream_key='certificates_verification',updated_at=now() where id=v_payment.id;
  insert into public.certificates(enrollment_id,student_id,course_id,certificate_number,verification_data)
  values(v_enrollment.id,v_payment.payer_id,v_enrollment.course_id,v_certificate_number,jsonb_build_object('payment_transaction_id',v_payment.id,'verification_status','verified','issue_type','paid_completion'));
  perform private.post_payment_to_financial_ledger(v_payment.id,'certificates_verification','academy_other_revenue',v_payment.amount_kes,v_payment.amount_kes,0,v_payment.payer_id,null,null,jsonb_build_object('certificate_number',v_certificate_number,'enrollment_id',v_enrollment.id));
 elsif v_payment.order_type='subscription' then
  begin v_invoice.id:=(v_payment.metadata->>'invoice_id')::uuid; exception when others then return jsonb_build_object('status','rejected','reason','invalid_invoice_reference'); end;
  select * into v_invoice from public.institution_invoices where id=v_invoice.id for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then return jsonb_build_object('status','rejected','reason','institution_invoice_unavailable'); end if;
  v_institution_id:=v_invoice.institution_id;
  if v_payment.institution_id is distinct from v_institution_id then return jsonb_build_object('status','rejected','reason','institution_invoice_mismatch'); end if;
  if not exists(select 1 from public.institution_members where institution_id=v_institution_id and profile_id=v_payment.payer_id and status='active' and member_role in ('owner','admin')) then
   return jsonb_build_object('status','rejected','reason','institution_billing_permission_required');
  end if;
  select coalesce(sum(amount_kes),0) into v_paid from public.institution_billing_payments where invoice_id=v_invoice.id and status='succeeded';
  if round(v_invoice.total_kes-v_paid,2)<>round(v_payment.amount_kes,2) then return jsonb_build_object('status','rejected','reason','institution_invoice_balance_mismatch'); end if;
  select price_key,price_amount_snapshot_kes into v_subscription_price,v_subscription_amount from public.institution_invoice_items where invoice_id=v_invoice.id and price_key in ('institution_monthly_subscription','institution_annual_subscription') order by created_at limit 1;
  if v_subscription_price is null or v_subscription_amount is null or v_subscription_amount<=0 then return jsonb_build_object('status','rejected','reason','institution_subscription_price_missing'); end if;
  v_cycle:=case when v_subscription_price='institution_annual_subscription' then 'annual' else 'monthly' end;
  update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),revenue_stream_key='institution_subscriptions',updated_at=now() where id=v_payment.id;
  insert into public.institution_billing_payments(invoice_id,institution_id,payment_transaction_id,amount_kes,provider,provider_reference,status,paid_at)
  values(v_invoice.id,v_institution_id,v_payment.id,v_payment.amount_kes,'mpesa',trim(p_receipt),'succeeded',now());
  update public.institution_invoices set status='paid',updated_at=now() where id=v_invoice.id;
  update public.institutions set billing_status='current',billing_cycle=v_cycle,next_billing_at=coalesce(v_invoice.period_end::timestamptz,now())+interval '1 day' where id=v_institution_id;
  insert into public.institution_subscriptions(institution_id,price_key,status,billing_cycle,amount_kes,currency,current_period_start,current_period_end,next_billing_at,last_payment_transaction_id)
  values(v_institution_id,v_subscription_price,'current',v_cycle,v_subscription_amount,'KES',coalesce(v_invoice.period_start::timestamptz,now()),coalesce(v_invoice.period_end::timestamptz,now()+case when v_cycle='annual' then interval '1 year' else interval '1 month' end),coalesce(v_invoice.period_end::timestamptz,now())+interval '1 day',v_payment.id)
  on conflict(institution_id) do update set price_key=excluded.price_key,status='current',billing_cycle=excluded.billing_cycle,amount_kes=excluded.amount_kes,currency='KES',current_period_start=excluded.current_period_start,current_period_end=excluded.current_period_end,next_billing_at=excluded.next_billing_at,last_payment_transaction_id=excluded.last_payment_transaction_id,updated_at=now();
  perform private.post_payment_to_financial_ledger(v_payment.id,'institution_subscriptions','academy_institution_subscription_revenue',v_payment.amount_kes,v_payment.amount_kes,0,v_payment.payer_id,null,null,jsonb_build_object('institution_id',v_institution_id,'invoice_id',v_invoice.id,'price_key',v_subscription_price));
 else
  return jsonb_build_object('status','rejected','reason','unsupported_order_type');
 end if;
 return jsonb_build_object('status','succeeded','payment_id',v_payment.id,'order_type',v_payment.order_type);
end; $function$
;
CREATE OR REPLACE FUNCTION private.complete_payment_refund(p_refund_request_id uuid, p_actor_id uuid, p_provider_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
 v_refund public.payment_refund_requests%rowtype; v_original public.payment_transactions%rowtype;
 v_instructor_id uuid; v_instructor_share numeric(12,2):=0; v_platform_share numeric(12,2); v_instructor_refund numeric(12,2):=0; v_platform_refund numeric(12,2);
 v_earned numeric(12,2); v_adjustments numeric(12,2); v_paid numeric(12,2); v_payable_debit numeric(12,2); v_recovery numeric(12,2);
 v_revenue_account text; v_payment uuid; v_total_refunded numeric(12,2);
begin
 select * into v_refund from public.payment_refund_requests where id=p_refund_request_id for update;
 if not found then raise exception 'Refund request not found'; end if;
 if v_refund.status='paid' then return jsonb_build_object('success',true,'duplicate',true); end if;
 if v_refund.status not in ('approved','processing') then raise exception 'Refund must be approved before completion'; end if;
 if length(trim(coalesce(p_provider_reference,'')))<5 then raise exception 'Verified provider refund reference is required'; end if;
 if exists(select 1 from public.payment_refund_requests where provider_reference=trim(p_provider_reference) and id<>p_refund_request_id) then raise exception 'Refund provider reference already used'; end if;
 select * into v_original from public.payment_transactions where id=v_refund.payment_transaction_id for update;
 if not found or v_original.status<>'succeeded' then raise exception 'Original successful payment not found'; end if;
 v_total_refunded:=coalesce(v_original.refunded_amount_kes,0)+v_refund.amount_kes;
 if v_total_refunded>v_original.amount_kes then raise exception 'Cumulative refunds exceed original payment amount'; end if;
 select instructor_id,instructor_amount_kes into v_instructor_id,v_instructor_share from public.instructor_ledger_entries where payment_transaction_id=v_original.id;
 v_instructor_share:=coalesce(v_instructor_share,0);
 if v_instructor_share>0 then
  v_instructor_refund:=round(v_refund.amount_kes*v_instructor_share/v_original.amount_kes,2);
  v_platform_refund:=v_refund.amount_kes-v_instructor_refund;
  select coalesce(sum(instructor_amount_kes),0) into v_earned from public.instructor_ledger_entries where instructor_id=v_instructor_id;
  select coalesce(sum(amount_kes),0) into v_adjustments from public.instructor_ledger_adjustments where instructor_id=v_instructor_id;
  select coalesce(sum(amount_kes),0) into v_paid from public.instructor_payout_requests where instructor_id=v_instructor_id and status='paid';
  v_payable_debit:=least(v_instructor_refund,greatest(v_earned-v_adjustments-v_paid,0));
  v_recovery:=v_instructor_refund-v_payable_debit;
 else
  v_platform_refund:=v_refund.amount_kes;
  select account_code into v_revenue_account from public.financial_ledger_entries
   where payment_transaction_id=v_original.id and credit_kes>0 and account_code<>'instructor_payable' limit 1;
 end if;
 insert into public.payment_transactions(payer_id,provider,provider_receipt,amount_kes,amount_original,currency,exchange_rate_kes,course_id,order_type,idempotency_key,revenue_stream_key,status,paid_at,metadata)
 values(v_original.payer_id,'manual_refund',trim(p_provider_reference),v_refund.amount_kes,v_refund.amount_kes,'KES',1,v_original.course_id,'refund',
 'refund:'||v_refund.id::text, v_original.revenue_stream_key,'succeeded',now(),
 jsonb_build_object('refund_request_id',v_refund.id,'original_payment_transaction_id',v_original.id,'recorded_by',p_actor_id))
 returning id into v_payment;
 if v_platform_refund>0 then
  insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,debit_kes,payer_id,description,metadata)
  values(v_payment,coalesce(v_original.revenue_stream_key,'individual_course_sales'),coalesce(v_revenue_account,case when v_instructor_share>0 then 'academy_course_revenue' else 'academy_other_revenue' end),v_platform_refund,v_original.payer_id,'Revenue reversed for customer refund',jsonb_build_object('original_payment_transaction_id',v_original.id,'refund_request_id',v_refund.id));
 end if;
 if v_payable_debit>0 then
  insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,debit_kes,payer_id,instructor_id,description,metadata)
  values(v_payment,coalesce(v_original.revenue_stream_key,'individual_course_sales'),'instructor_payable',v_payable_debit,v_original.payer_id,v_instructor_id,'Instructor payable reversed for customer refund',jsonb_build_object('original_payment_transaction_id',v_original.id,'refund_request_id',v_refund.id));
 end if;
 if v_recovery>0 then
  insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,debit_kes,payer_id,instructor_id,description,metadata)
  values(v_payment,coalesce(v_original.revenue_stream_key,'individual_course_sales'),'instructor_recovery_receivable',v_recovery,v_original.payer_id,v_instructor_id,'Instructor recovery receivable for refund after prior payout',jsonb_build_object('original_payment_transaction_id',v_original.id,'refund_request_id',v_refund.id));
 end if;
 insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,credit_kes,payer_id,description,metadata)
 values(v_payment,coalesce(v_original.revenue_stream_key,'individual_course_sales'),'payment_clearing',v_refund.amount_kes,v_original.payer_id,'Refund disbursed from provider clearing',jsonb_build_object('original_payment_transaction_id',v_original.id,'refund_request_id',v_refund.id,'provider_reference',trim(p_provider_reference)));
 if v_instructor_refund>0 then
  insert into public.instructor_ledger_adjustments(instructor_id,original_payment_transaction_id,refund_request_id,amount_kes,reason)
  values(v_instructor_id,v_original.id,v_refund.id,v_instructor_refund,'Customer refund: '||left(v_refund.reason,200));
 end if;
 update public.payment_transactions set refunded_amount_kes=v_total_refunded,updated_at=now() where id=v_original.id;
 if v_total_refunded>=v_original.amount_kes and v_original.enrollment_id is not null then
  update public.enrollments set status='refunded' where id=v_original.enrollment_id and status in ('active','completed');
 end if;
 update public.payment_refund_requests set status='paid',provider_reference=trim(p_provider_reference),refund_transaction_id=v_payment,paid_at=now(),updated_at=now() where id=v_refund.id;
 return jsonb_build_object('success',true,'refund_transaction_id',v_payment,'instructor_recovery_kes',v_recovery);
end; $function$
;
revoke all on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
revoke all on function private.complete_payment_refund(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.complete_payment_refund(uuid,uuid,text) to service_role;