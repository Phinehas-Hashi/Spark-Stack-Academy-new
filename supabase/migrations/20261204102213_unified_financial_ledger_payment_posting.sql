-- Unified financial journal and payment-to-revenue classification.
-- Successful payments are posted atomically from verified provider callbacks.
-- Institution payments remain blocked until verified merchant settlement exists.

alter table public.payment_transactions
  add column if not exists revenue_stream_key text references public.commercial_revenue_streams(stream_key),
  add column if not exists institution_id uuid references public.institutions(id),
  add column if not exists commission_rate_snapshot numeric(7,6)
    check (commission_rate_snapshot is null or (commission_rate_snapshot >= 0 and commission_rate_snapshot <= 1));

update public.payment_transactions
set revenue_stream_key = case
  when order_type='course' then 'individual_course_sales'
  when order_type='membership' then 'premium_learner_memberships'
  when order_type='subscription' then 'institution_subscriptions'
  when order_type='digital_product' then 'digital_learning_marketplace'
  when order_type='bootcamp' then 'events_workshops_bootcamps'
  else revenue_stream_key end
where revenue_stream_key is null;

create table if not exists public.financial_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  payment_transaction_id uuid not null references public.payment_transactions(id) on delete restrict,
  revenue_stream_key text not null references public.commercial_revenue_streams(stream_key),
  account_code text not null check (account_code in (
    'payment_clearing','academy_course_revenue','academy_membership_revenue',
    'academy_other_revenue','instructor_payable','institution_payable',
    'refunds_payable','payment_processing_expense'
  )),
  debit_kes numeric(14,2) not null default 0 check (debit_kes>=0),
  credit_kes numeric(14,2) not null default 0 check (credit_kes>=0),
  currency text not null default 'KES' check (currency='KES'),
  payer_id uuid references public.profiles(id),
  instructor_id uuid references public.profiles(id),
  institution_id uuid references public.institutions(id),
  description text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  posted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check ((debit_kes>0 and credit_kes=0) or (credit_kes>0 and debit_kes=0)),
  unique(payment_transaction_id,account_code)
);

create index if not exists financial_ledger_stream_posted_idx
  on public.financial_ledger_entries(revenue_stream_key,posted_at desc);
create index if not exists financial_ledger_account_posted_idx
  on public.financial_ledger_entries(account_code,posted_at desc);
create index if not exists financial_ledger_institution_posted_idx
  on public.financial_ledger_entries(institution_id,posted_at desc) where institution_id is not null;

alter table public.financial_ledger_entries enable row level security;
revoke all on public.financial_ledger_entries from anon,authenticated;
grant all on public.financial_ledger_entries to service_role;

create or replace function private.prevent_financial_ledger_mutation()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  raise exception 'Financial ledger entries are append-only; post a correcting entry instead.';
end;
$$;
drop trigger if exists financial_ledger_append_only on public.financial_ledger_entries;
create trigger financial_ledger_append_only before update or delete
on public.financial_ledger_entries for each row
execute function private.prevent_financial_ledger_mutation();

create or replace function private.post_payment_to_financial_ledger(
  p_payment_id uuid,p_stream_key text,p_account_revenue text,p_gross numeric,
  p_platform numeric,p_instructor numeric,p_payer_id uuid,p_instructor_id uuid,
  p_institution_id uuid,p_metadata jsonb default '{}'::jsonb
) returns void language plpgsql security definer
set search_path=pg_catalog,public,private as $$
begin
  if p_gross is null or p_gross<=0 or coalesce(p_platform,0)<0 or coalesce(p_instructor,0)<0
     or round(coalesce(p_platform,0)+coalesce(p_instructor,0),2)<>round(p_gross,2) then
    raise exception 'Invalid financial allocation for payment %',p_payment_id;
  end if;
  if p_institution_id is not null then
    raise exception 'Institution settlement must use a verified institution merchant settlement workflow.';
  end if;
  insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,debit_kes,payer_id,description,metadata)
  values(p_payment_id,p_stream_key,'payment_clearing',p_gross,p_payer_id,'Verified payment received into provider clearing',coalesce(p_metadata,'{}'::jsonb))
  on conflict(payment_transaction_id,account_code) do nothing;
  if coalesce(p_platform,0)>0 then
    insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,credit_kes,payer_id,description,metadata)
    values(p_payment_id,p_stream_key,p_account_revenue,p_platform,p_payer_id,'Academy-recognised revenue',coalesce(p_metadata,'{}'::jsonb))
    on conflict(payment_transaction_id,account_code) do nothing;
  end if;
  if coalesce(p_instructor,0)>0 then
    if p_instructor_id is null then raise exception 'Instructor payable has no instructor beneficiary for payment %',p_payment_id; end if;
    insert into public.financial_ledger_entries(payment_transaction_id,revenue_stream_key,account_code,credit_kes,payer_id,instructor_id,description,metadata)
    values(p_payment_id,p_stream_key,'instructor_payable',p_instructor,p_payer_id,p_instructor_id,'Instructor earnings payable',coalesce(p_metadata,'{}'::jsonb))
    on conflict(payment_transaction_id,account_code) do nothing;
  end if;
end;
$$;
revoke all on function private.post_payment_to_financial_ledger(uuid,text,text,numeric,numeric,numeric,uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.post_payment_to_financial_ledger(uuid,text,text,numeric,numeric,numeric,uuid,uuid,uuid,jsonb) to service_role;

create or replace function private.process_mpesa_stk_callback(
  p_checkout_request_id text,p_result_code integer,p_result_desc text,
  p_amount numeric,p_receipt text,p_phone text,p_payload jsonb
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,private as $$
declare
  v_payment public.payment_transactions%rowtype;
  v_course public.courses%rowtype;
  v_rate numeric(7,6):=0.25;
  v_platform numeric(12,2);
  v_instructor numeric(12,2);
  v_phone text;
  v_plan_key text;
  v_duration interval;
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
    if v_payment.course_id is null or v_payment.enrollment_id is null then
      return jsonb_build_object('status','rejected','reason','missing_course_or_enrollment');
    end if;
    select * into v_course from public.courses where id=v_payment.course_id for update;
    if not found or v_course.institution_id is not null then
      return jsonb_build_object('status','rejected','reason','course_not_settleable');
    end if;
    select coalesce(nullif(value->>'rate','')::numeric,0.25) into v_rate
    from public.commercial_settings where setting_key='marketplace_commission';
    v_rate:=coalesce(v_rate,0.25);
    if v_rate<0 or v_rate>1 then raise exception 'Marketplace commission setting is outside the permitted range'; end if;
    v_platform:=round(v_payment.amount_kes*v_rate,2);
    v_instructor:=v_payment.amount_kes-v_platform;
    update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),paid_at=now(),
      provider_payload=coalesce(p_payload,'{}'::jsonb),revenue_stream_key='individual_course_sales',
      commission_rate_snapshot=v_rate,updated_at=now() where id=v_payment.id;
    update public.enrollments set status='active',enrolled_at=coalesce(enrolled_at,now())
    where id=v_payment.enrollment_id and course_id=v_payment.course_id and student_id=v_payment.payer_id;
    if not found then raise exception 'Matching pending enrolment was not found for payment %',v_payment.id; end if;
    insert into public.instructor_ledger_entries(
      instructor_id,payment_transaction_id,gross_amount_kes,platform_amount_kes,
      instructor_amount_kes,commission_rate,currency,original_gross_amount,exchange_rate_kes
    ) values(v_course.instructor_id,v_payment.id,v_payment.amount_kes,v_platform,v_instructor,v_rate,'KES',v_payment.amount_kes,1)
    on conflict(payment_transaction_id) do nothing;
    perform private.post_payment_to_financial_ledger(
      v_payment.id,'individual_course_sales','academy_course_revenue',v_payment.amount_kes,
      v_platform,v_instructor,v_payment.payer_id,v_course.instructor_id,null,
      jsonb_build_object('course_id',v_course.id,'commission_rate',v_rate)
    );
  elsif v_payment.order_type='membership' then
    v_plan_key:=v_payment.metadata->>'plan_key';
    if v_plan_key is null or v_plan_key not in ('premium_monthly','premium_annual')
       or v_payment.course_id is not null or v_payment.enrollment_id is not null then
      return jsonb_build_object('status','rejected','reason','invalid_membership_order');
    end if;
    v_duration:=case when v_plan_key='premium_annual' then interval '1 year' else interval '1 month' end;
    update public.payment_transactions set status='succeeded',provider_receipt=trim(p_receipt),paid_at=now(),
      provider_payload=coalesce(p_payload,'{}'::jsonb),revenue_stream_key='premium_learner_memberships',updated_at=now()
    where id=v_payment.id;
    insert into public.student_memberships(student_id,plan_key,status,starts_at,ends_at,current_payment_transaction_id)
    values(v_payment.payer_id,v_plan_key,'active',now(),now()+v_duration,v_payment.id)
    on conflict(student_id) do update set plan_key=excluded.plan_key,status='active',
      starts_at=case when public.student_memberships.status='active' and public.student_memberships.ends_at>now()
        then public.student_memberships.starts_at else now() end,
      ends_at=greatest(public.student_memberships.ends_at,now())+v_duration,
      current_payment_transaction_id=excluded.current_payment_transaction_id,updated_at=now();
    perform private.post_payment_to_financial_ledger(
      v_payment.id,'premium_learner_memberships','academy_membership_revenue',
      v_payment.amount_kes,v_payment.amount_kes,0,v_payment.payer_id,null,null,
      jsonb_build_object('plan_key',v_plan_key)
    );
  else
    return jsonb_build_object('status','rejected','reason','unsupported_order_type');
  end if;
  return jsonb_build_object('status','succeeded','payment_id',v_payment.id,'order_type',v_payment.order_type);
end;
$$;

revoke all on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
revoke all on function public.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
