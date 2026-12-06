-- Founder-controlled price catalogue, paid assessment entitlements and certificate issuance.
create table if not exists public.commercial_price_catalogue (
 price_key text primary key, revenue_stream_key text not null references public.commercial_revenue_streams(stream_key),
 label text not null, description text not null default '', amount_kes numeric(12,2),
 currency text not null default 'KES' check(currency='KES'), billing_unit text not null default 'one_time',
 status text not null default 'draft' check(status in ('draft','pending_approval','approved','retired')),
 approved_by uuid references public.profiles(id), approved_at timestamptz,
 updated_by uuid references public.profiles(id), updated_at timestamptz not null default now(),
 check ((status='approved' and amount_kes is not null and amount_kes>0 and approved_by is not null and approved_at is not null) or status<>'approved')
);
create table if not exists public.commercial_price_history (
 id uuid primary key default gen_random_uuid(), price_key text not null references public.commercial_price_catalogue(price_key),
 previous_amount_kes numeric(12,2), new_amount_kes numeric(12,2) not null,
 changed_by uuid references public.profiles(id), reason text not null default '',
 action text not null check(action in ('created','price_changed','approved','retired')), created_at timestamptz not null default now()
);
alter table public.commercial_price_catalogue enable row level security;
alter table public.commercial_price_history enable row level security;
revoke all on public.commercial_price_catalogue,public.commercial_price_history from anon,authenticated;
grant all on public.commercial_price_catalogue,public.commercial_price_history to service_role;
insert into public.commercial_price_catalogue(price_key,revenue_stream_key,label,description,billing_unit,status) values
 ('premium_monthly','premium_learner_memberships','Premium learner membership — monthly','Monthly learner membership. Price requires Founder approval.','month','draft'),
 ('premium_annual','premium_learner_memberships','Premium learner membership — annual','Annual learner membership. Price requires Founder approval.','year','draft'),
 ('assessment_standard','assessments_examinations','Standard assessment','Paid assessment access. Price requires Founder approval.','attempt_bundle','draft'),
 ('examination_proctored','assessments_examinations','Proctored examination','Supervised examination access. Price requires Founder approval.','exam','draft'),
 ('assessment_retake','assessments_examinations','Assessment retake','Additional assessment retake. Price requires Founder approval.','attempt','draft'),
 ('certificate_completion','certificates_verification','Course completion certificate','Digital course completion certificate issuance. Price requires Founder approval.','certificate','draft'),
 ('certificate_verification','certificates_verification','Certificate verification','Official certificate verification service. Price requires Founder approval.','verification','draft'),
 ('certificate_replacement','certificates_verification','Certificate replacement','Replacement certificate issuance. Price requires Founder approval.','certificate','draft')
on conflict(price_key) do nothing;
create or replace function public.set_commercial_price(p_price_key text,p_amount_kes numeric,p_founder_id uuid,p_reason text default '')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_previous numeric(12,2);
begin
 if p_founder_id is null then raise exception 'Founder identity is required'; end if;
 if p_amount_kes is null or p_amount_kes<=0 or p_amount_kes>10000000 then raise exception 'Price must be greater than zero and within the permitted limit'; end if;
 select amount_kes into v_previous from public.commercial_price_catalogue where price_key=p_price_key for update;
 if not found then raise exception 'Unknown price catalogue key'; end if;
 update public.commercial_price_catalogue set amount_kes=p_amount_kes,status='approved',approved_by=p_founder_id,approved_at=now(),updated_by=p_founder_id,updated_at=now() where price_key=p_price_key;
 insert into public.commercial_price_history(price_key,previous_amount_kes,new_amount_kes,changed_by,reason,action)
 values(p_price_key,v_previous,p_amount_kes,p_founder_id,left(coalesce(p_reason,''),500),case when v_previous is null then 'created' when v_previous<>p_amount_kes then 'price_changed' else 'approved' end);
 if p_price_key in ('premium_monthly','premium_annual') then
  insert into public.platform_pricing(pricing_key,amount_kes,currency,updated_by,updated_at) values(p_price_key,p_amount_kes,'KES',p_founder_id,now())
  on conflict(pricing_key) do update set amount_kes=excluded.amount_kes,currency='KES',updated_by=excluded.updated_by,updated_at=now();
  insert into public.platform_pricing_history(pricing_key,previous_amount_kes,new_amount_kes,changed_by,reason) values(p_price_key,v_previous,p_amount_kes,p_founder_id,left(coalesce(p_reason,''),500));
 end if;
 return jsonb_build_object('success',true,'price_key',p_price_key,'amount_kes',p_amount_kes,'status','approved');
end; $$;
revoke all on function public.set_commercial_price(text,numeric,uuid,text) from public,anon,authenticated;
grant execute on function public.set_commercial_price(text,numeric,uuid,text) to service_role;
alter table public.quizzes add column if not exists is_paid boolean not null default false;
alter table public.quizzes add column if not exists pricing_key text references public.commercial_price_catalogue(price_key);
alter table public.quizzes add constraint quizzes_paid_price_required check ((is_paid=false and pricing_key is null) or (is_paid=true and pricing_key in ('assessment_standard','examination_proctored')));
create table if not exists public.assessment_access_grants (
 id uuid primary key default gen_random_uuid(),quiz_id uuid not null references public.quizzes(id) on delete cascade,
 student_id uuid not null references public.profiles(id),payment_transaction_id uuid not null unique references public.payment_transactions(id),
 price_key text not null references public.commercial_price_catalogue(price_key),granted_at timestamptz not null default now()
);
alter table public.quiz_attempts add column if not exists assessment_access_grant_id uuid references public.assessment_access_grants(id);
alter table public.assessment_access_grants enable row level security;
revoke all on public.assessment_access_grants from anon,authenticated;
grant all on public.assessment_access_grants to service_role;
alter table public.payment_transactions drop constraint if exists payment_transactions_order_type_check;
alter table public.payment_transactions add constraint payment_transactions_order_type_check
 check(order_type in ('course','membership','subscription','bundle','mentorship','digital_product','bootcamp','service','assessment','certificate'));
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
 v_phone text; v_plan_key text; v_duration interval; v_price_key text; v_certificate_number text;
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
 else
  return jsonb_build_object('status','rejected','reason','unsupported_order_type');
 end if;
 return jsonb_build_object('status','succeeded','payment_id',v_payment.id,'order_type',v_payment.order_type);
end; $function$;

revoke all on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
revoke all on function public.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
