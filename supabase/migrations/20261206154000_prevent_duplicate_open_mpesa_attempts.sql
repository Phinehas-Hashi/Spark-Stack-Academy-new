-- Prevent parallel unresolved M-Pesa checkouts for order types that previously
-- relied only on per-request idempotency keys.
-- Existing payment rows are preserved; current production duplicate course attempts
-- have provider checkout references, so the full course-scope unique index is deferred
-- until those attempts are reconciled.

create unique index if not exists payment_transactions_one_open_membership_per_payer_uidx
  on public.payment_transactions (payer_id)
  where provider = 'mpesa'
    and order_type = 'membership'
    and status in ('initiated', 'pending');

create unique index if not exists payment_transactions_one_open_assessment_per_quiz_uidx
  on public.payment_transactions (payer_id, (metadata->>'quiz_id'))
  where provider = 'mpesa'
    and order_type = 'assessment'
    and status in ('initiated', 'pending');

create unique index if not exists payment_transactions_one_open_certificate_per_enrollment_uidx
  on public.payment_transactions (payer_id, (metadata->>'enrollment_id'))
  where provider = 'mpesa'
    and order_type = 'certificate'
    and status in ('initiated', 'pending');

create unique index if not exists payment_transactions_one_open_institution_invoice_uidx
  on public.payment_transactions (payer_id, (metadata->>'invoice_id'))
  where provider = 'mpesa'
    and order_type = 'subscription'
    and status in ('initiated', 'pending');

-- A submission with no CheckoutRequestID is ambiguous. Keep at most one such
-- in-flight attempt for a course, preventing repeated STK submissions while the
-- original request is still being reconciled.
create unique index if not exists payment_transactions_one_unreferenced_course_attempt_uidx
  on public.payment_transactions (payer_id, course_id)
  where provider = 'mpesa'
    and order_type = 'course'
    and status in ('initiated', 'pending')
    and provider_checkout_id is null;
