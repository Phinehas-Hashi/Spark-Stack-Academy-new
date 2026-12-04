alter table public.certificates
 add column if not exists verification_code text not null default upper(replace(gen_random_uuid()::text,'-','')),
 add column if not exists status text not null default 'active',
 add column if not exists replacement_count integer not null default 0,
 add column if not exists last_replaced_at timestamptz;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='certificates_status_check') then
  alter table public.certificates add constraint certificates_status_check check(status in ('active','revoked'));
 end if;
end $$;
create unique index if not exists certificates_verification_code_uidx on public.certificates(verification_code);
create table if not exists public.certificate_verification_history(
 id uuid primary key default gen_random_uuid(),
 certificate_id uuid not null references public.certificates(id) on delete restrict,
 student_id uuid not null references public.profiles(id) on delete restrict,
 certificate_number text not null unique,
 verification_code text not null unique,
 status text not null check(status in ('replaced','revoked')),
 replacement_certificate_number text,
 replaced_at timestamptz not null default now()
);
create table if not exists public.certificate_replacement_requests(
 id uuid primary key default gen_random_uuid(),
 certificate_id uuid not null references public.certificates(id) on delete restrict,
 student_id uuid not null references public.profiles(id) on delete restrict,
 reason text not null check(length(trim(reason)) between 10 and 500),
 status text not null default 'requested' check(status in ('requested','completed','rejected','cancelled')),
 payment_transaction_id uuid unique references public.payment_transactions(id) on delete restrict,
 amount_kes numeric(12,2),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists certificate_replacement_student_idx on public.certificate_replacement_requests(student_id,created_at desc);
create index if not exists certificate_replacement_cert_idx on public.certificate_replacement_requests(certificate_id,status);
alter table public.certificate_verification_history enable row level security;
alter table public.certificate_replacement_requests enable row level security;
revoke all on public.certificate_verification_history,public.certificate_replacement_requests from public,anon,authenticated;
grant all on public.certificate_verification_history,public.certificate_replacement_requests to service_role;
alter table public.payment_transactions drop constraint if exists payment_transactions_order_type_check;
alter table public.payment_transactions add constraint payment_transactions_order_type_check
 check(order_type = any(array['course','membership','subscription','bundle','mentorship','digital_product','bootcamp','service','assessment','certificate','certificate_replacement','payout','refund']));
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
 v_phone text; v_plan_key text; v_duration interval; v_price_key text; v_certificate_number text; v_invoice public.institution_invoices%rowtype; v_subscription_price text; v_paid numeric(12,2); v_institution_id uuid; v_cycle text; v_subscription_amount numeric(12,2); v_replacement public.certificate_replacement_requests%rowtype; v_old_certificate public.certificates%rowtype; v_new_verification_code text;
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
 elsif v_payment.order_type='certificate_replacement' then
  v_price_key:=v_payment.metadata->>'price_key';
  if v_price_key<>'certificate_replacement' then return jsonb_build_object('status','rejected','reason','invalid_certificate_replacement_price_key'); end if;
  begin
   select * into v_replacement from public.certificate_replacement_requests
   where id=(v_payment.metadata->>'replacement_request_id')::uuid and student_id=v_payment.payer_id and status='requested' for update;
  exception when others then return jsonb_build_object('status','rejected','reason','invalid_replacement_request'); end;
  if not found then return jsonb_build_object('status','rejected','reason','replacement_request_unavailable'); end if;
  select * into v_old_certificate from public.certificates where id=v_replacement.certificate_id and student_id=v_payment.payer_id and status='active' for update;
  if not found then return jsonb_build_object('status','rejected','reason','certificate_not_replaceable'); end if;
  v_new_verification_code:=upper(replace(gen_random_uuid()::text,'-',''));
  v_certificate_number:='SSA-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),paid_at=now(),provider_payload=coalesce(p_payload,'{}'::jsonb),revenue_stream_key='certificates_verification',updated_at=now() where id=v_payment.id;
  insert into public.certificate_verification_history(certificate_id,student_id,certificate_number,verification_code,status,replacement_certificate_number,replaced_at)
  values(v_old_certificate.id,v_old_certificate.student_id,v_old_certificate.certificate_number,v_old_certificate.verification_code,'replaced',v_certificate_number,now());
  update public.certificates set certificate_number=v_certificate_number,verification_code=v_new_verification_code,
   issued_at=now(),status='active',replacement_count=replacement_count+1,last_replaced_at=now(),
   verification_data=coalesce(verification_data,'{}'::jsonb)||jsonb_build_object('last_replacement_payment_id',v_payment.id,'previous_certificate_number',v_old_certificate.certificate_number,'verification_status','verified')
  where id=v_old_certificate.id;
  update public.certificate_replacement_requests set status='completed',payment_transaction_id=v_payment.id,amount_kes=v_payment.amount_kes,updated_at=now() where id=v_replacement.id;
  perform private.post_payment_to_financial_ledger(v_payment.id,'certificates_verification','academy_other_revenue',v_payment.amount_kes,v_payment.amount_kes,0,v_payment.payer_id,null,null,jsonb_build_object('certificate_number',v_certificate_number,'replacement_request_id',v_replacement.id,'replaced_certificate_number',v_old_certificate.certificate_number));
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
revoke all on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
