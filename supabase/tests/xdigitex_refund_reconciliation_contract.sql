-- XDigi Phase 4 contract checks.
-- Run only in the agreed post-implementation GitHub/Supabase test phase.
-- This file is a test scaffold; it is intentionally not executed during implementation.

do $$
declare
  v_request_def text;
  v_fee_constraint text;
  v_recovery_constraint text;
  v_approval_def text;
begin
  if to_regprocedure('private.request_payment_refund(uuid,uuid,numeric,text,text,text)') is null
     or to_regprocedure('public.request_payment_refund(uuid,uuid,numeric,text,text,text)') is null
     or to_regprocedure('private.review_payment_refund(uuid,uuid,text,text)') is null
     or to_regprocedure('private.complete_payment_refund(uuid,uuid,text)') is null then
    raise exception 'Manual refund lifecycle functions are incomplete';
  end if;

  if to_regclass('public.payment_refund_requests') is null
     or to_regclass('public.payment_refund_events') is null
     or to_regclass('public.xdigitex_settlement_reconciliations') is null then
    raise exception 'Refund or XDigi reconciliation tables are missing';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='payment_refund_requests'
      and column_name='exception_type'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='payment_refund_requests'
      and column_name='refund_policy_version'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='payment_refund_requests'
      and column_name='policy_acknowledged_at'
  ) then
    raise exception 'Limited-refund exception and policy acknowledgement fields are missing';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='payment_refund_requests'
      and column_name='proof_storage_path'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='payment_refund_requests'
      and column_name='transaction_fee_deduction_kes'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='payment_refund_requests'
      and column_name='fee_verified_by'
  ) then
    raise exception 'Refund proof or fee verification fields are missing';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgrelid='public.payment_refund_requests'::regclass
      and tgname='payment_refund_evidence_approval_guard'
      and not tgisinternal
  ) then
    raise exception 'Database approval guard for manual refunds is missing';
  end if;

  v_approval_def := pg_get_functiondef('private.enforce_refund_evidence_before_approval()'::regprocedure);
  if position('old.status <> ''approved''' in v_approval_def)=0
     or position('fee_verified_by' in v_approval_def)=0
     or position('proof_storage_path' in v_approval_def)=0
     or position('exception_type' in v_approval_def)=0
     or position('refund_policy_version' in v_approval_def)=0
     or position('policy_acknowledged_at' in v_approval_def)=0
     or position('2026-12-08-v1' in v_approval_def)=0 then
    raise exception 'Refund approval guard does not enforce evidence, verified fees and the acknowledged limited-refund policy';
  end if;

  if not exists (
    select 1 from storage.buckets
    where id='payment-refund-evidence' and public=false
      and file_size_limit=5242880
  ) then
    raise exception 'Private refund evidence bucket or upload limit is missing';
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and (coalesce(qual,'') like '%payment-refund-evidence%'
        or coalesce(with_check,'') like '%payment-refund-evidence%')
  ) then
    raise exception 'Refund evidence bucket must not have direct client storage policies';
  end if;

  v_request_def := pg_get_functiondef(
    'private.request_payment_refund(uuid,uuid,numeric,text,text,text)'::regprocedure
  );
  if position('p_exception_type' in v_request_def)=0
     or position('p_policy_version' in v_request_def)=0
     or position('requested_amount_kes' in v_request_def)=0
     or position('v_reserved_gross' in v_request_def)=0
     or position('greatest(v_reserved_gross' in v_request_def)=0 then
    raise exception 'Refund request does not reserve gross amount across repeat claims';
  end if;

  if not has_function_privilege('service_role',
       'public.request_payment_refund(uuid,uuid,numeric,text,text,text)', 'EXECUTE')
     or has_function_privilege('anon',
       'public.request_payment_refund(uuid,uuid,numeric,text,text,text)', 'EXECUTE')
     or has_function_privilege('authenticated',
       'public.request_payment_refund(uuid,uuid,numeric,text,text,text)', 'EXECUTE') then
    raise exception 'Refund request RPC grants are not restricted to service_role';
  end if;

  if not exists (
    select 1 from pg_indexes
    where schemaname='public' and indexname='xdigitex_webhook_inbox_recovery_queue_idx'
  ) or not exists (
    select 1 from pg_indexes
    where schemaname='public' and indexname='xdigitex_webhook_inbox_due_recovery_idx'
  ) then
    raise exception 'XDigi webhook recovery queue indexes are missing';
  end if;

  if to_regprocedure('private.claim_xdigitex_recovery_events(integer)') is null
     or to_regprocedure('public.claim_xdigitex_recovery_events(integer)') is null then
    raise exception 'XDigi recovery claim RPC is missing';
  end if;

  if not has_function_privilege('service_role',
       'public.claim_xdigitex_recovery_events(integer)', 'EXECUTE')
     or has_function_privilege('anon',
       'public.claim_xdigitex_recovery_events(integer)', 'EXECUTE')
     or has_function_privilege('authenticated',
       'public.claim_xdigitex_recovery_events(integer)', 'EXECUTE') then
    raise exception 'XDigi recovery claim RPC grants are not restricted to service_role';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='xdigitex_webhook_inbox'
      and column_name='claim_token'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='xdigitex_webhook_inbox'
      and column_name='next_retry_at'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='xdigitex_webhook_inbox'
      and column_name='dead_lettered_at'
  ) then
    raise exception 'XDigi recovery claim and retry lifecycle columns are missing';
  end if;

  select pg_get_constraintdef(oid) into v_recovery_constraint
  from pg_constraint
  where conrelid='public.xdigitex_webhook_inbox'::regclass
    and conname='xdigitex_webhook_inbox_processing_status_check';
  if v_recovery_constraint is null
     or position('dead_lettered' in v_recovery_constraint)=0
     or position('processing' in v_recovery_constraint)=0 then
    raise exception 'XDigi recovery processing/dead-letter states are missing';
  end if;

  if to_regprocedure('private.record_xdigitex_statement_line(text,text,numeric,numeric,numeric,jsonb)') is null
     or to_regprocedure('public.record_xdigitex_statement_line(text,text,numeric,numeric,numeric,jsonb)') is null then
    raise exception 'XDigi statement reconciliation RPC is missing';
  end if;

  select pg_get_constraintdef(oid) into v_fee_constraint
  from pg_constraint
  where conrelid='public.payment_refund_requests'::regclass
    and conname='payment_refund_fee_within_requested_amount';
  if v_fee_constraint is null
     or position('transaction_fee_deduction_kes' in v_fee_constraint)=0 then
    raise exception 'Refund gross/fee/net arithmetic constraint is missing';
  end if;
end;
$$;
