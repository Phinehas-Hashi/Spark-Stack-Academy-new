# Unified payments v3 rollout

## Current boundary

The rebuild lives on `rebuild/unified-payments-v3`. It is not merged or deployed. Production M-Pesa checkout must remain disabled until the database migrations, sandbox lifecycle tests, and production configuration review are complete.

The production migration history currently does not include the digital-product catalogue and purchase migrations. The live financial-ledger account constraint also does not yet permit `academy_institution_subscription_revenue` or `instructor_recovery_receivable`. Do not apply only the newest dispatcher migrations: apply the complete missing sequence below in order.

## Migration sequence to validate

1. `20261205170000_founder_digital_product_catalogue.sql`
2. `20261205200000_digital_product_purchases_and_callback.sql`
3. `20261206150000_unified_mpesa_callback_dispatcher.sql`
4. `20261206151000_mpesa_callback_inbox_replay.sql`
5. `20261206152000_restore_approved_30_70_commission.sql`
6. `20261206153000_complete_financial_account_codes_and_commission_fallback.sql`
7. `20261206154000_prevent_duplicate_open_mpesa_attempts.sql`\n8. `20261206155000_atomic_course_checkout_guard.sql`

These migrations are additive or replace database functions/constraints. They do not delete payment transactions, ledger rows, receipts, refunds, payout history, or existing digital products. Validate them on an isolated database before production application.

The production audit found two pending course-payment attempts for the same learner and course. Both have Safaricom checkout references and neither has a receipt or definitive result. Preserve both records and reconcile them with Safaricom before considering any full unique course-attempt constraint. The application guard blocks further attempts for that course while either remains open. Database uniqueness covers open membership, assessment, certificate, institution-invoice, and unreferenced course attempts. The atomic course guard migration seeds one guard key for every learner/course with any open course payment, preserving duplicate payment rows, then enforces a unique durable guard key at payment insertion. A guard is released only after no open course attempts remain.

## Required server environment

Confirm these keys exist and contain the intended environment-specific values in the deployment platform. Never print their values in logs or support messages.

- `MPESA_ENVIRONMENT`
- `MPESA_CONSUMER_KEY`
- `MPESA_CONSUMER_SECRET`
- `MPESA_SHORTCODE`
- `MPESA_PASSKEY`
- `MPESA_CALLBACK_URL`
- `MPESA_CALLBACK_TOKEN`

The callback URL must be the HTTPS base URL for `/api/payments/mpesa/callback`. The application appends the callback token as a query parameter. Keep the token secret and avoid logging full callback URLs.

## Sandbox acceptance matrix

- Valid Kenyan phone normalization and invalid phone rejection.
- Positive whole-KSh amount validation and invalid amount rejection.
- STK accepted response persists checkout and merchant references.
- OAuth failure and explicit STK rejection become failed attempts.
- STK request timeout or uncertain response remains held for reconciliation; never tell the learner to retry immediately.
- Callback success validates amount, payer phone, receipt uniqueness, and order-specific prerequisites before settlement.
- Callback cancellation (ResultCode 1032) and other definitive provider failures do not grant access.
- Duplicate callback cannot duplicate enrolment, membership, entitlement, certificate, ledger posting, or receipt.
- Callback arriving before checkout reference persistence is durably captured and replayed.
- Query reconciliation never grants access without a validated callback receipt.
- Verify settlement for course, membership, assessment, certificate, certificate replacement, institution subscription invoice, digital product, and Verified Plus.
- Verify partial and full refunds, refund provider-reference uniqueness, and instructor recovery after prior payout.
- Verify instructor payout requires an approved request and a recorded M-Pesa provider reference; payout amount cannot exceed available reconciled balance.
- Verify ledger debits equal credits for each completed payment, refund, and payout.

## Release gates

1. PostgreSQL syntax validation and database contract tests pass.
2. Type-check, lint, Next.js production build, and Edge Function type-check pass.
3. All migrations apply cleanly to an isolated database.
4. Sandbox tests pass for each supported order type and duplicate/retry conditions.
5. Founder commercial settings and M-Pesa environment are reviewed without exposing secrets.
6. Only then open/approve the production rollout. Do not merge or deploy on the basis of a green Next.js build alone.
