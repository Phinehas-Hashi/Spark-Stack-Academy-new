# Daraja M-Pesa production readiness

## Current verified deployment state

- The unified M-Pesa v3 implementation is merged into `main` in commit `d25f8f77e08cbaae7b57c44dbe16bb0ebff858ae`.
- The production Vercel deployment is READY and serves the production alias.
- The eight payment migrations listed below are recorded in the production Supabase migration history.
- Safaricom Daraja is the sole approved M-Pesa provider. Do not add or activate a third-party payment aggregator without a new founder decision.
- The production project is currently configured to use the Daraja sandbox. Production collections are disabled by the commercial payment-provider setting.
- No claim is made that end-to-end Daraja acceptance is complete.

## Applied payment migrations

The following migrations have been applied to production and their versions verified in migration history:

1. `20261205170000_founder_digital_product_catalogue.sql`
2. `20261205200000_digital_product_purchases_and_callback.sql`
3. `20261206150000_unified_mpesa_callback_dispatcher.sql`
4. `20261206151000_mpesa_callback_inbox_replay.sql`
5. `20261206152000_restore_approved_30_70_commission.sql`
6. `20261206153000_complete_financial_account_codes_and_commission_fallback.sql`
7. `20261206154000_prevent_duplicate_open_mpesa_attempts.sql`
8. `20261206155000_atomic_course_checkout_guard.sql`

The live database includes the unified callback dispatcher, durable callback inbox/replay, digital-product settlement tables, the approved 30% Academy / 70% instructor course commission, and atomic course checkout guards.

Do not reapply these migrations to production. Any future schema change must be generated, reviewed, tested against an isolated database, and applied through the normal migration process.

## Current reconciliation hold

The latest production audit found two unresolved course-payment attempts, both KSh 1,500. Each has a persisted Daraja checkout reference but neither has a provider receipt, a `paid_at` timestamp, or a corresponding callback-inbox event.

Safaricom status queries returned provider-side HTTP 500 responses and a timeout during the audit. These responses do not prove payment success or failure.

Required handling:

- Preserve both transaction records and their checkout references.
- Do not initiate replacement STK prompts for these orders while the attempts remain unresolved.
- Do not manufacture callbacks, receipts, or provider result codes.
- Do not grant course access without a validated successful callback and settlement.
- Reconcile against authoritative Safaricom sandbox records or provider support before changing either transaction to a terminal state.

## Required server environment

Confirm that these server-side variables exist for the intended environment. Never print their values in logs, issues, pull requests, or support messages.

- `MPESA_ENVIRONMENT`
- `MPESA_CONSUMER_KEY`
- `MPESA_CONSUMER_SECRET`
- `MPESA_SHORTCODE`
- `MPESA_PASSKEY`
- `MPESA_CALLBACK_URL`
- `MPESA_CALLBACK_TOKEN`

The callback URL must resolve over HTTPS to `/api/payments/mpesa/callback`. The application appends the callback token as a query parameter. Verify the effective URL without exposing the token. Confirm that the deployed environment and Daraja credentials belong to the same environment.

The Vercel environment-variable listing exposes key names and metadata but redacts secret values. Existence of a variable is not proof that its value is correct. A successful STK acceptance is not proof that Safaricom can reach the callback endpoint.

## Daraja sandbox acceptance matrix

Complete these tests in a controlled sandbox environment, with test identities and no production financial side effects:

- Kenyan phone normalization and invalid phone rejection.
- Positive whole-KSh amount validation and invalid amount rejection.
- OAuth failure and explicit STK rejection handling.
- Accepted STK response persists checkout and merchant request references.
- STK timeout, network failure, malformed response, and uncertain provider outcome remain held for reconciliation; no automatic duplicate prompt.
- Callback authentication rejects missing, invalid, and malformed tokens.
- Valid success callback checks checkout correlation, amount, payer phone, receipt uniqueness, and order-specific prerequisites before settlement.
- Callback cancellation (including ResultCode 1032) and other definitive provider failures do not grant access.
- Duplicate callback delivery cannot duplicate enrolment, membership, entitlement, certificate, receipt, or ledger posting.
- Callback arriving before checkout-reference persistence is durably captured and replayed.
- Unknown checkout references are retained for reconciliation and never grant access.
- Status-query success without a validated callback receipt never grants access.
- Verify all supported order types: course, membership, assessment, certificate, certificate replacement, institution subscription invoice, digital product, and Verified Plus.
- Verify partial and full refunds, refund-reference uniqueness, and instructor recovery after prior payout.
- Verify payout requires an approved request and a recorded provider reference, and cannot exceed available reconciled balance.
- Verify ledger debits equal credits for each completed payment, refund, and payout.

## Automated validation: current coverage and gap

The main GitHub Actions workflow currently validates:

- TypeScript, ESLint, and the Next.js production build.
- Spark Verified retention Edge Function type-checking.
- PostgreSQL migration syntax.
- Checkout guard lifecycle and legacy-row preservation.
- Concurrent checkout submission protection.

The file `supabase/tests/payment_settlement_contract.sql` exists, but the current workflow does not execute it. It asserts the presence of settlement functions, constraints, specialized dispatch paths, callback inbox, and checkout guards.

Do not describe this contract as passing in CI until the workflow applies the complete required schema/migrations to an isolated PostgreSQL/Supabase-compatible test database and executes it successfully. The current checkout-guard fixture is intentionally smaller and is not a substitute for the complete settlement schema.

The current workflow also does not perform real Daraja sandbox acceptance for every order type. A green CI run is not proof of provider callback delivery or end-to-end settlement.

## Production release gates

1. Reconcile all existing unresolved sandbox attempts using authoritative provider evidence.
2. Verify the effective callback URL, token configuration, and deployed callback reachability without exposing secrets.
3. Execute the settlement contract in an isolated database with the complete schema.
4. Add automated tests for callback signature/token validation, replay, duplicate callbacks, mismatched amounts/phones, and ledger balance.
5. Complete the Daraja sandbox acceptance matrix across all supported order types.
6. Review production Daraja credentials and commercial activation settings without exposing secret values.
7. Obtain explicit founder approval before enabling production collections.
8. After approval, perform a controlled production smoke test with an agreed low-risk payment and verified callback/receipt. Do not use fabricated callbacks or manually force settlement.

Until all gates pass, keep production collections disabled and retain Daraja sandbox configuration. Do not merge or deploy solely because the application build is green.
