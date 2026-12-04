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
  perform pg_advisory_xact_lock(hashtextextended(v_instructor_id::text,0));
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
 insert into public.payment_refund_events(refund_request_id,actor_profile_id,event_type,previous_status,new_status,note,provider_reference,refund_transaction_id)
 values(v_refund.id,p_actor_id,'paid',v_refund.status,'paid','Provider refund reference reconciled',trim(p_provider_reference),v_payment);
 return jsonb_build_object('success',true,'refund_transaction_id',v_payment,'instructor_recovery_kes',v_recovery);
end; $function$
;
revoke all on function private.complete_payment_refund(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.complete_payment_refund(uuid,uuid,text) to service_role;
