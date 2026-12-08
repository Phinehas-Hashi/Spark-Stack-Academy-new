-- Phase 4: manual-only refunds with evidence and explicit transaction-fee accounting.
-- Automated XDigi refunds are intentionally unavailable. Staff must execute refunds
-- through a verified provider channel and record the real provider reference.

alter table public.payment_refund_requests
  add column if not exists requested_amount_kes numeric(12,2),
  add column if not exists transaction_fee_deduction_kes numeric(12,2) not null default 0,
  add column if not exists proof_storage_path text,
  add column if not exists proof_original_filename text,
  add column if not exists proof_mime_type text,
  add column if not exists proof_size_bytes bigint,
  add column if not exists proof_uploaded_at timestamptz,
  add column if not exists fee_verified_by uuid references public.profiles(id),
  add column if not exists fee_verified_at timestamptz,
  add column if not exists fee_note text not null default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname='payment_refund_fee_nonnegative') then
    alter table public.payment_refund_requests
      add constraint payment_refund_fee_nonnegative
      check (transaction_fee_deduction_kes >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='payment_refund_requested_amount_positive') then
    alter table public.payment_refund_requests
      add constraint payment_refund_requested_amount_positive
      check (requested_amount_kes is null or requested_amount_kes > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='payment_refund_proof_size_limit') then
    alter table public.payment_refund_requests
      add constraint payment_refund_proof_size_limit
      check (proof_size_bytes is null or proof_size_bytes between 1 and 5242880);
  end if;
  if not exists (select 1 from pg_constraint where conname='payment_refund_fee_within_requested_amount') then
    alter table public.payment_refund_requests
      add constraint payment_refund_fee_within_requested_amount
      check (
        requested_amount_kes is null
        or (transaction_fee_deduction_kes <= requested_amount_kes
            and amount_kes = requested_amount_kes - transaction_fee_deduction_kes)
      ) not valid;
  end if;
end $$;

comment on column public.payment_refund_requests.requested_amount_kes is
  'Gross amount requested by the customer before any verified non-refundable payment processing charge.';
comment on column public.payment_refund_requests.amount_kes is
  'Net amount approved for manual disbursement and posted to the refund ledger.';
comment on column public.payment_refund_requests.transaction_fee_deduction_kes is
  'Actual non-refundable provider transaction charge deducted after staff verification; never estimate this value.';
comment on column public.payment_refund_requests.proof_storage_path is
  'Private Supabase Storage object path for customer-supplied payment proof; never store a public URL.';
comment on column public.payment_refund_requests.fee_note is
  'Staff explanation and source for the verified transaction fee deduction.';

alter table public.payment_refund_events
  drop constraint if exists payment_refund_events_event_type_check;
alter table public.payment_refund_events
  add constraint payment_refund_events_event_type_check
  check (event_type in ('requested','approved','rejected','processing','paid','failed','proof_submitted','fee_adjusted','manual_review'));

