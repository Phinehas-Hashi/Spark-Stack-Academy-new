-- Payment settlement contract checks.
-- Run with the Supabase database test workflow after applying all migrations.

do $$
declare
  v_settlement text;
  v_dispatch text;
  v_account_check text;
  v_order_check text;
  v_guard_release text;
begin
  if to_regprocedure('private.dispatch_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb)') is null then
    raise exception 'Missing unified M-Pesa callback dispatcher';
  end if;
  if to_regprocedure('private.replay_mpesa_callback_inbox(text)') is null then
    raise exception 'Missing durable callback replay function';
  end if;
  if to_regprocedure('private.process_mpesa_digital_product_callback(text,integer,text,numeric,text,text,jsonb)') is null then
    raise exception 'Missing digital product settlement function';
  end if;
  if to_regprocedure('private.process_mpesa_verified_plus_callback(text,integer,text,numeric,text,text,jsonb)') is null then
    raise exception 'Missing Verified Plus settlement function';
  end if;

  select pg_get_constraintdef(oid) into v_account_check
  from pg_constraint
  where conrelid='public.financial_ledger_entries'::regclass
    and conname='financial_ledger_entries_account_code_check';
  if v_account_check is null
     or position('academy_institution_subscription_revenue' in v_account_check)=0
     or position('instructor_recovery_receivable' in v_account_check)=0 then
    raise exception 'Financial ledger account constraint is missing required settlement accounts';
  end if;

  select pg_get_constraintdef(oid) into v_order_check
  from pg_constraint
  where conrelid='public.payment_transactions'::regclass
    and conname='payment_transactions_order_type_check';
  if v_order_check is null
     or position('certificate_replacement' in v_order_check)=0
     or position('verification_plus' in v_order_check)=0
     or position('digital_product' in v_order_check)=0 then
    raise exception 'Payment order type constraint is missing supported payment categories';
  end if;

  v_settlement := pg_get_functiondef(
    'private.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb)'::regprocedure
  );
  if position('0.30' in v_settlement)=0 then
    raise exception 'Course commission fallback is not the approved 30 percent';
  end if;
  if position('certificate_replacement' in v_settlement)=0
     or position('assessment' in v_settlement)=0
     or position('subscription' in v_settlement)=0 then
    raise exception 'General settlement handler is missing a supported order type';
  end if;

  v_dispatch := pg_get_functiondef(
    'private.dispatch_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb)'::regprocedure
  );
  if position('digital_product' in v_dispatch)=0
     or position('verification_plus' in v_dispatch)=0 then
    raise exception 'Unified dispatcher is missing a specialized settlement route';
  end if;

  if to_regclass('public.digital_products') is null
     or to_regclass('public.digital_product_purchases') is null then
    raise exception 'Digital product catalogue and purchase entitlements are missing';
  end if;

  if not exists (
    select 1 from information_schema.tables
    where table_schema='public' and table_name='mpesa_callback_inbox'
  ) then
    raise exception 'Missing durable M-Pesa callback inbox';
  end if;

  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='payment_transactions_one_open_membership_per_payer_uidx')
     or not exists (select 1 from pg_indexes where schemaname='public' and indexname='payment_transactions_one_open_assessment_per_quiz_uidx')
     or not exists (select 1 from pg_indexes where schemaname='public' and indexname='payment_transactions_one_open_certificate_per_enrollment_uidx')
     or not exists (select 1 from pg_indexes where schemaname='public' and indexname='payment_transactions_one_open_institution_invoice_uidx')
     or not exists (select 1 from pg_indexes where schemaname='public' and indexname='payment_transactions_one_unreferenced_course_attempt_uidx') then
    raise exception 'Missing order-level M-Pesa open-attempt uniqueness safeguards';
  end if;

  if to_regclass('private.mpesa_course_checkout_guards') is null
     or to_regprocedure('private.claim_mpesa_course_checkout_guard()') is null
     or to_regprocedure('private.release_mpesa_course_checkout_guard()') is null
     or not exists (
       select 1 from pg_trigger
       where tgrelid='public.payment_transactions'::regclass
         and tgname='payment_transactions_claim_mpesa_course_checkout_guard'
         and not tgisinternal
     )
     or not exists (
       select 1 from pg_trigger
       where tgrelid='public.payment_transactions'::regclass
         and tgname='payment_transactions_release_mpesa_course_checkout_guard'
         and not tgisinternal
     ) then
    raise exception 'Atomic course checkout guard is missing';
  end if;

  v_guard_release := pg_get_functiondef(
    'private.release_mpesa_course_checkout_guard()'::regprocedure
  );
  if position('pg_advisory_xact_lock' in v_guard_release)=0 then
    raise exception 'Course checkout guard release is missing serialized terminal-transition handling';
  end if;

end;
$$;
