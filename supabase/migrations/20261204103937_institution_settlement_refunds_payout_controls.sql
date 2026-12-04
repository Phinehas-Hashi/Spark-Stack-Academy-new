
-- Institution subscriptions, direct merchant settlement, refunds and instructor payout accounting.
alter table public.payment_transactions drop constraint if exists payment_transactions_order_type_check;
alter table public.payment_transactions add constraint payment_transactions_order_type_check
 check(order_type = any(array['course','membership','subscription','bundle','mentorship','digital_product','bootcamp','service','assessment','certificate','payout','refund']));
alter table public.payment_transactions add column if not exists refunded_amount_kes numeric(12,2) not null default 0 check(refunded_amount_kes>=0);
insert into public.commercial_price_catalogue(price_key,revenue_stream_key,label,description,billing_unit,status)
values
 ('institution_monthly_subscription','institution_subscriptions','Institution subscription — monthly','Monthly Academy institution workspace subscription. Founder approval required.','month','draft'),
 ('institution_annual_subscription','institution_subscriptions','Institution subscription — annual','Annual Academy institution workspace subscription. Founder approval required.','year','draft')
on conflict(price_key) do nothing;
alter table public.institution_invoice_items add column if not exists price_key text references public.commercial_price_catalogue(price_key);
alter table public.institution_invoice_items add column if not exists price_amount_snapshot_kes numeric(12,2);
create table if not exists public.institution_subscriptions(
 id uuid primary key default gen_random_uuid(), institution_id uuid not null unique references public.institutions(id) on delete restrict,
 price_key text not null references public.commercial_price_catalogue(price_key),
 status text not null default 'trialing' check(status in ('trialing','current','past_due','suspended','cancelled')),
 billing_cycle text not null check(billing_cycle in ('monthly','annual')),
 amount_kes numeric(12,2) not null check(amount_kes>0), currency text not null default 'KES' check(currency='KES'),
 trial_started_at timestamptz, trial_ends_at timestamptz, current_period_start timestamptz, current_period_end timestamptz,
 next_billing_at timestamptz, last_payment_transaction_id uuid references public.payment_transactions(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.institution_merchant_accounts(
 id uuid primary key default gen_random_uuid(), institution_id uuid not null references public.institutions(id) on delete restrict,
 provider text not null default 'mpesa' check(provider in ('mpesa')), account_type text not null check(account_type in ('paybill','till')),
 merchant_name text not null, merchant_number text not null, account_reference text,
 status text not null default 'pending_verification' check(status in ('pending_verification','verified','rejected','suspended')),
 verification_note text not null default '', verified_by uuid references public.profiles(id), verified_at timestamptz,
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists institution_merchant_accounts_active_unique
 on public.institution_merchant_accounts(institution_id,provider,merchant_number,coalesce(account_reference,'')) where status='verified';
create unique index if not exists institution_merchant_one_verified_per_org
 on public.institution_merchant_accounts(institution_id) where status='verified';
create index if not exists institution_merchant_accounts_org_idx on public.institution_merchant_accounts(institution_id,status);
create table if not exists public.institution_course_orders(
 id uuid primary key default gen_random_uuid(), institution_id uuid not null references public.institutions(id) on delete restrict,
 course_id uuid not null references public.courses(id) on delete restrict, student_id uuid not null references public.profiles(id) on delete restrict,
 merchant_account_id uuid not null references public.institution_merchant_accounts(id) on delete restrict,
 amount_kes numeric(12,2) not null check(amount_kes>0), currency text not null default 'KES' check(currency='KES'),
 status text not null default 'pending' check(status in ('pending','paid','cancelled','expired')),
 idempotency_key uuid not null, provider_reference text, settlement_amount_kes numeric(12,2),
 settlement_evidence jsonb not null default '{}'::jsonb, settlement_recorded_by uuid references public.profiles(id),
 settled_at timestamptz, enrollment_id uuid references public.enrollments(id),
 expires_at timestamptz not null default now()+interval '48 hours', created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(student_id,idempotency_key)
);
create unique index if not exists institution_course_orders_provider_ref_unique on public.institution_course_orders(provider_reference) where provider_reference is not null;
create index if not exists institution_course_orders_org_status_idx on public.institution_course_orders(institution_id,status,created_at desc);
create index if not exists institution_course_orders_student_idx on public.institution_course_orders(student_id,created_at desc);
create table if not exists public.payment_refund_requests(
 id uuid primary key default gen_random_uuid(), payment_transaction_id uuid not null references public.payment_transactions(id) on delete restrict,
 payer_id uuid not null references public.profiles(id), amount_kes numeric(12,2) not null check(amount_kes>0),
 reason text not null check(length(trim(reason))>=10),
 status text not null default 'requested' check(status in ('requested','approved','rejected','processing','paid','failed')),
 reviewer_id uuid references public.profiles(id), reviewed_at timestamptz, reviewer_note text not null default '',
 provider_reference text, refund_transaction_id uuid references public.payment_transactions(id), paid_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists payment_refund_requests_provider_ref_unique on public.payment_refund_requests(provider_reference) where provider_reference is not null;
create unique index if not exists payment_refund_requests_refund_txn_unique on public.payment_refund_requests(refund_transaction_id) where refund_transaction_id is not null;
create index if not exists payment_refund_requests_status_idx on public.payment_refund_requests(status,created_at desc);
create index if not exists payment_refund_requests_payment_idx on public.payment_refund_requests(payment_transaction_id,status);
create table if not exists public.instructor_ledger_adjustments(
 id uuid primary key default gen_random_uuid(), instructor_id uuid not null references public.profiles(id),
 original_payment_transaction_id uuid not null references public.payment_transactions(id),
 refund_request_id uuid not null unique references public.payment_refund_requests(id),
 amount_kes numeric(12,2) not null check(amount_kes>0), reason text not null, created_at timestamptz not null default now()
);
create table if not exists public.instructor_payout_events(
 id uuid primary key default gen_random_uuid(), payout_request_id uuid not null references public.instructor_payout_requests(id),
 actor_profile_id uuid not null references public.profiles(id),
 event_type text not null check(event_type in ('requested','approved','rejected','processing','paid','reopened')),
 previous_status text, new_status text not null, note text not null default '', provider_reference text,
 payment_transaction_id uuid references public.payment_transactions(id), created_at timestamptz not null default now()
);
alter table public.institution_subscriptions enable row level security;
alter table public.institution_merchant_accounts enable row level security;
alter table public.institution_course_orders enable row level security;
alter table public.payment_refund_requests enable row level security;
alter table public.instructor_ledger_adjustments enable row level security;
alter table public.instructor_payout_events enable row level security;
revoke all on public.institution_subscriptions,public.institution_merchant_accounts,public.institution_course_orders,
 public.payment_refund_requests,public.instructor_ledger_adjustments,public.instructor_payout_events from anon,authenticated;
grant all on public.institution_subscriptions,public.institution_merchant_accounts,public.institution_course_orders,
 public.payment_refund_requests,public.instructor_ledger_adjustments,public.instructor_payout_events to service_role;
create or replace function private.prevent_financial_audit_mutation()
returns trigger language plpgsql set search_path=pg_catalog as $$ begin raise exception 'Financial audit records are append-only.'; end; $$;
drop trigger if exists instructor_ledger_adjustments_append_only on public.instructor_ledger_adjustments;
create trigger instructor_ledger_adjustments_append_only before update or delete on public.instructor_ledger_adjustments for each row execute function private.prevent_financial_audit_mutation();
drop trigger if exists instructor_payout_events_append_only on public.instructor_payout_events;
create trigger instructor_payout_events_append_only before update or delete on public.instructor_payout_events for each row execute function private.prevent_financial_audit_mutation();
create or replace function private.start_institution_trial_on_application()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
 new.trial_started_at:=coalesce(new.trial_started_at,now());
 new.trial_ends_at:=coalesce(new.trial_ends_at,new.trial_started_at+interval '14 days');
 if new.billing_status='not_configured' then new.billing_status:='trial'; end if;
 return new;
end; $$;
drop trigger if exists institutions_trial_start_on_insert on public.institutions;
create trigger institutions_trial_start_on_insert before insert on public.institutions for each row execute function private.start_institution_trial_on_application();
create or replace function private.prevent_financial_audit_mutation()
returns trigger language plpgsql set search_path=pg_catalog as $$ begin raise exception 'Financial audit records are append-only.'; end; $$;

CREATE OR REPLACE FUNCTION private.request_instructor_payout(p_instructor_id uuid, p_mpesa_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_earned numeric(12,2); v_adjustments numeric(12,2); v_reserved numeric(12,2); v_available numeric(12,2); v_id uuid; v_end date:=current_date; v_start date:=current_date-13;
begin
 if p_instructor_id is null or p_mpesa_phone !~ '^254[17][0-9]{8}$' then raise exception 'Invalid instructor payout request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_instructor_id::text,0));
 select coalesce(sum(instructor_amount_kes),0) into v_earned from public.instructor_ledger_entries where instructor_id=p_instructor_id;
 select coalesce(sum(amount_kes),0) into v_adjustments from public.instructor_ledger_adjustments where instructor_id=p_instructor_id;
 select coalesce(sum(amount_kes),0) into v_reserved from public.instructor_payout_requests where instructor_id=p_instructor_id and status in ('requested','under_review','approved','processing','paid');
 v_available:=floor(greatest(v_earned-v_adjustments-v_reserved,0)*100)/100;
 if v_available<=0 then raise exception 'No available instructor earnings to request'; end if;
 insert into public.instructor_payout_requests(instructor_id,period_start,period_end,amount_kes,payout_method,mpesa_phone,status)
 values(p_instructor_id,v_start,v_end,v_available,'mpesa',p_mpesa_phone,'requested') returning id into v_id;
 insert into public.instructor_payout_events(payout_request_id,actor_profile_id,event_type,previous_status,new_status,note)
 values(v_id,p_instructor_id,'requested',null,'requested','Biweekly earnings payout request submitted');
 return jsonb_build_object('success',true,'payout_request_id',v_id,'amount_kes',v_available);
end; $function$
;
CREATE OR REPLACE FUNCTION private.confirm_institution_course_order(p_order_id uuid, p_actor_id uuid, p_provider_reference text, p_settlement_amount numeric, p_evidence jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_order public.institution_course_orders%rowtype; v_enrollment uuid;
begin
 select * into v_order from public.institution_course_orders where id=p_order_id for update;
 if not found then raise exception 'Institution course order not found'; end if;
 if v_order.status='paid' then return jsonb_build_object('success',true,'duplicate',true,'enrollment_id',v_order.enrollment_id); end if;
 if v_order.status<>'pending' or v_order.expires_at<now() then raise exception 'Institution course order is no longer payable'; end if;
 if length(trim(coalesce(p_provider_reference,'')))<5 or round(coalesce(p_settlement_amount,0),2)<>round(v_order.amount_kes,2) then raise exception 'Merchant settlement reference or amount is invalid'; end if;
 if exists(select 1 from public.institution_course_orders where provider_reference=trim(p_provider_reference) and id<>p_order_id) then raise exception 'Merchant settlement reference has already been used'; end if;
 if not exists(select 1 from public.institution_members where institution_id=v_order.institution_id and profile_id=p_actor_id and status='active' and member_role in ('owner','admin')) then raise exception 'Institution finance permission required'; end if;
 insert into public.enrollments(course_id,student_id,institution_id,status,enrolled_at)
 values(v_order.course_id,v_order.student_id,v_order.institution_id,'active',now())
 on conflict(course_id,student_id) do update set status='active',institution_id=excluded.institution_id,enrolled_at=coalesce(public.enrollments.enrolled_at,now())
 returning id into v_enrollment;
 update public.institution_course_orders set status='paid',provider_reference=trim(p_provider_reference),settlement_amount_kes=p_settlement_amount,
 settlement_evidence=coalesce(p_evidence,'{}'::jsonb),settlement_recorded_by=p_actor_id,settled_at=now(),enrollment_id=v_enrollment,updated_at=now()
 where id=p_order_id;
 return jsonb_build_object('success',true,'enrollment_id',v_enrollment,'institution_id',v_order.institution_id,'course_id',v_order.course_id);
end; $function$
;
CREATE OR REPLACE FUNCTION private.complete_instructor_payout(p_payout_request_id uuid, p_actor_id uuid, p_provider_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_payout public.instructor_payout_requests%rowtype; v_earned numeric(12,2); v_adjustments numeric(12,2); v_paid numeric(12,2); v_other_reserved numeric(12,2); v_payment uuid;
begin
 select * into v_payout from public.instructor_payout_requests where id=p_payout_request_id for update;
 if not found then raise exception 'Payout request not found'; end if;
 if v_payout.status='paid' then return jsonb_build_object('success',true,'duplicate',true); end if;
 if v_payout.status not in ('approved','processing') then raise exception 'Payout must be approved before recording disbursement'; end if;
 if length(trim(coalesce(p_provider_reference,'')))<5 then raise exception 'A verified M-Pesa B2C/provider reference is required'; end if;
 if exists(select 1 from public.instructor_payout_requests where provider_reference=trim(p_provider_reference) and id<>p_payout_request_id) then raise exception 'Provider reference already used'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_payout.instructor_id::text,0));
 select coalesce(sum(instructor_amount_kes),0) into v_earned from public.instructor_ledger_entries where instructor_id=v_payout.instructor_id;
 select coalesce(sum(amount_kes),0) into v_adjustments from public.instructor_ledger_adjustments where instructor_id=v_payout.instructor_id;
 select coalesce(sum(amount_kes),0) into v_paid from public.instructor_payout_requests where instructor_id=v_payout.instructor_id and status='paid';
 select coalesce(sum(amount_kes),0) into v_other_reserved from public.instructor_payout_requests where instructor_id=v_payout.instructor_id and id<>p_payout_request_id and status in ('requested','under_review','approved','processing');
 if v_payout.amount_kes>greatest(v_earned-v_adjustments-v_paid-v_other_reserved,0) then raise exception 'Payout exceeds reconciled available instructor balance'; end if;
 insert into public.payment_transactions(payer_id,provider,provider_receipt,amount_kes,amount_original,currency,exchange_rate_kes,order_type,idempotency_key,status,paid_at,metadata)
 values(v_payout.instructor_id,'manual_mpesa_b2c',trim(p_provider_reference),v_payout.amount_kes,v_payout.amount_kes,'KES',1,'payout','instructor-payout:'||v_payout.id::text,'succeeded',now(),
 jsonb_build_object('payout_request_id',v_payout.id,'instructor_id',v_payout.instructor_id,'recorded_by',p_actor_id,'provider_reference',trim(p_provider_reference)))
 returning id into v_payment;
 insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,debit_kes,description,metadata)
 values(v_payment,'individual_course_sales','instructor_payable',v_payout.amount_kes,'Instructor payout disbursed',jsonb_build_object('payout_request_id',v_payout.id));
 insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,credit_kes,description,metadata)
 values(v_payment,'individual_course_sales','payment_clearing',v_payout.amount_kes,'Cash disbursed to instructor',jsonb_build_object('payout_request_id',v_payout.id,'provider_reference',trim(p_provider_reference)));
 update public.instructor_payout_requests set status='paid',provider_reference=trim(p_provider_reference),paid_at=now(),reviewed_by=p_actor_id,reviewed_at=coalesce(reviewed_at,now()) where id=v_payout.id;
 insert into public.instructor_payout_events(payout_request_id,actor_profile_id,event_type,previous_status,new_status,note,provider_reference,payment_transaction_id)
 values(v_payout.id,p_actor_id,'paid',v_payout.status,'paid','Provider transfer reference recorded',trim(p_provider_reference),v_payment);
 return jsonb_build_object('success',true,'payment_transaction_id',v_payment);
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
revoke all on function private.request_instructor_payout(uuid,text) from public,anon,authenticated;
grant execute on function private.request_instructor_payout(uuid,text) to service_role;
revoke all on function private.confirm_institution_course_order(uuid,uuid,text,numeric,jsonb) from public,anon,authenticated;
grant execute on function private.confirm_institution_course_order(uuid,uuid,text,numeric,jsonb) to service_role;
revoke all on function private.complete_instructor_payout(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.complete_instructor_payout(uuid,uuid,text) to service_role;
revoke all on function private.complete_payment_refund(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.complete_payment_refund(uuid,uuid,text) to service_role;
