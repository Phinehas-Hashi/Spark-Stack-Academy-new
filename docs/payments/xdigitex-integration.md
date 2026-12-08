# Xdigitex payment integration

## Current implementation

The Academy XDigi integration is provider-specific and remains separate from the existing Safaricom Daraja checkout implementation.

### Provider and checkout foundation

- Server-only provider client: `src/lib/payments/xdigitex.ts`.
- Server-only API key configuration. The key is never exposed to browser code.
- Card and mobile-money checkout initiation with HTTPS-only callback and webhook URLs.
- Authenticated provider status lookup. A webhook payload is treated as an untrusted notification because the supplied provider documentation does not define a webhook signature or signing secret.
- Founder-controlled provider and gateway activation through `commercial_settings.payment_providers.xdigitex`.
- Production webhook inbox with event deduplication, processing state, and provider-reference lookup.
- Automatic replay of a webhook that arrives before the provider reference is persisted, triggered immediately after the checkout route saves that reference.
- Payment initiation and status polling are disabled on Vercel Preview deployments.

### Academy order types

The existing checkout endpoint supports:

- Individual public course purchases.
- Premium monthly and annual learner memberships.

The service checkout endpoint supports:

- Paid assessments and examinations, using approved assessment prices and requiring an active course enrolment.
- Course completion certificates, requiring a completed enrolment and preventing a second certificate for the same enrolment.
- Certificate replacements, requiring a requested replacement and an active original certificate.
- Institution subscription invoices, requiring an active institution owner/admin billing role and using the remaining invoice balance.
- Digital learning products, requiring a published paid KES product and no existing granted purchase.
- Spark Verified Plus monthly and annual subscriptions, requiring the feature flag, an enabled plan, and active Basic Verified status.

Student-facing payment-method controls are connected to the relevant assessment, certificate, replacement, digital-product, and course/membership screens. Institution invoice and Verified Plus checkout screens also expose XDigi card/mobile options. The common payment-return page supports student and institution/instructor accounts.

### Settlement and fulfilment

- The original `process_xdigitex_payment` SQL function settles course, membership, assessment, certificate, certificate replacement, and institution subscription invoice transactions.
- The phase 1/2 branch adds `process_xdigitex_extended_payment` for digital-product entitlements and Verified Plus subscriptions/entitlements.
- The extension also permits `xdigitex` as a digital-product purchase source while preserving the existing M-Pesa source.
- Both settlement functions are restricted to the server-side service role through invoker-security public wrappers.
- Authenticated provider status, exact reference, amount, and KES currency are checked before settlement.
- Existing Daraja routes, callbacks, receipt handling, and settlement functions are not rewritten by XDigi.

### Database migration status

The four original XDigi migrations are already recorded in the connected production Supabase migration history:

1. `20261207100000_xdigitex_provider_foundation.sql`
2. `20261207110000_xdigitex_webhook_inbox.sql`
3. `20261207120000_xdigitex_atomic_settlement.sql`
4. `20261207130000_xdigitex_checkout_guards.sql`

The additional phase 1/2 migration `20261208090000_xdigitex_extended_order_fulfillment.sql`, Phase 3 migration `20261208100000_xdigitex_financial_reconciliation.sql`, Phase 4 migrations `20261208110000_manual_refund_evidence_and_fee_controls.sql`, `20261208120000_private_refund_evidence_storage.sql`, and `20261208121000_enforce_refund_evidence_and_fee_approval.sql`, `20261208122000_reserve_gross_refund_amounts.sql`, `20261208123000_xdigitex_recovery_queue_index.sql`, and `20261208124000_xdigitex_recovery_claims_and_backoff.sql` are committed only on the feature branch. None has been applied to production. They must be reviewed and applied in the agreed release sequence after all phases and GitHub workflow checks are complete.

## Deliberate exclusions and remaining work

- Institution-owned course purchases still use the institution merchant settlement path. XDigi must not be used for these until direct institution settlement, merchant-of-record responsibilities, and provider payout support are designed and verified.
- The Academy refund foundation already tracks refund requests, approvals, processing, provider references, refund transactions, refund events, and instructor-ledger adjustments. XDigi Phase 3 deliberately does not call a refund endpoint because the provider API contract supplied to the project does not document one. Staff must execute an approved refund through a confirmed provider channel, then record the actual provider refund reference through the existing audited completion workflow. Never mark a refund paid from a customer webhook or an unverified note.
- Reversals and chargebacks are not treated as ordinary refunds. They require a provider-originated case/reference and a separately reviewed financial adjustment; no automated XDigi reversal API is assumed.
- Phase 3 adds provider fee/net snapshots to successful XDigi payment transactions and an `xdigitex_settlement_reconciliations` queue. Where the authenticated provider status response supplies `fee`, `net_amount`, `fee_percent`, `charge_amount`, or `charge_currency`, these are captured server-side. Missing provider fee/net values remain explicitly pending rather than being estimated.
- The service-role-only `record_xdigitex_statement_line` RPC records an actual statement line (gross, fee, net, statement reference) and marks it matched or variance. It rejects arithmetic inconsistency where gross minus fee does not equal net. Statement ingestion remains manual until XDigi provides a documented statement API/export format.
- The provider's fee schedule and settlement timing must be confirmed from the merchant dashboard/statements before fee accounting is finalized.
- The webhook provider documentation supplied to the project does not document a signature. The server therefore re-queries the authenticated status endpoint and validates the reference, amount, currency, and terminal status.
- Automated workflow, integration, and live-payment tests are intentionally deferred until all implementation phases are complete. Phase 4 adds the non-executed SQL contract scaffold `supabase/tests/xdigitex_refund_reconciliation_contract.sql` for the refund proof/fee guards, private bucket, gross refund reservation, RPC permissions, recovery indexes and claim RPC, recovery state columns, and statement reconciliation functions.
- The KSh 1 live test must use a controlled server-priced test transaction; it must not alter normal course, membership, or product prices.

## Merchant readiness and activation

Keep the provider disabled for general checkout until the release gates are satisfied. Activation requires:

- `XDIGITEX_API_KEY` configured as a server-only Production environment variable.
- `XDIGITEX_KYC_APPROVED=true` only after merchant approval is confirmed.
- `APP_BASE_URL` set to the canonical HTTPS production origin.
- Founder approval of XDigi and the individual card/mobile gateways.
- Successful automated checks and a controlled low-value live payment with verified fulfilment.

Never expose or print the API key. Do not change the existing M-Pesa Daraja configuration as part of XDigi activation.

### Phase 4: manual refund policy and evidence controls

- Automated XDigi refunds are **unavailable**. No refund endpoint is called or assumed.
- A customer must submit a refund request with proof of the original payment (for example, a provider receipt or transaction confirmation). Proof must be stored as a private storage object; public proof URLs are not permitted.
- Staff verify the original successful transaction, the payer, the amount received, the reason, and the evidence before approving any refund.
- The gross amount requested, actual verified non-refundable transaction charge, and net amount approved for disbursement are recorded separately. The existing `amount_kes` field remains the net amount used by the refund ledger; `requested_amount_kes` records the gross request and `transaction_fee_deduction_kes` records the actual fee deduction.
- The fee must come from the actual provider transaction/settlement record or another verifiable provider source. Do not estimate, invent, or apply a percentage that has not been confirmed. If the charge cannot be verified, leave the fee deduction at zero and send the request for manual review rather than withholding an assumed amount.
- The customer must be shown the gross request, verified fee deduction, and net refund amount before approval. Staff record the fee source/explanation and reviewer identity.
- After approval, staff execute the refund manually through the confirmed provider channel. Only after the transfer is verified may staff complete the existing audited refund workflow with the real provider refund reference. Never mark a refund paid based only on customer proof or an internal note.
- The additive migrations `20261208110000_manual_refund_evidence_and_fee_controls.sql`, `20261208120000_private_refund_evidence_storage.sql`, `20261208121000_enforce_refund_evidence_and_fee_approval.sql`, `20261208122000_reserve_gross_refund_amounts.sql` add proof metadata, a private evidence bucket, database approval guards, gross refund reservation, and explicit fee accounting. They are branch-only and must be reviewed and tested before release.
- Reversals and chargebacks remain a separate reviewed process; they are not automatically converted into customer refunds.


### Phase 4: implemented manual refund evidence workflow

- Student refund submission now requires payment proof (JPG, PNG, or PDF, maximum 5 MB) and stores it in the private `payment-refund-evidence` bucket. The object path is private; the browser does not receive a public storage URL.
- Founder refund review creates a short-lived signed URL only after founder authorization. The signed link expires after 60 seconds.
- The Founder records the actual non-refundable provider charge and a note identifying its evidence source. A verified zero fee is allowed; an estimated or undocumented percentage is not.
- The system calculates `net refund = gross requested amount - verified transaction fee`, stores the values separately, and records the reviewer and an append-only refund event/audit entry.
- Approval is blocked in both the Founder API and a database trigger unless proof metadata and a verified fee decision exist and the net amount matches the calculation. The request function reserves the gross amount across pending and completed requests, preventing a customer from opening a second request to reclaim the retained provider fee.
- The existing audited manual completion workflow continues to require the actual provider refund reference. Its refund transaction and ledger entries use the net amount paid to the customer, leaving the verified non-refundable charge unreversed.
- Automated XDigi refund execution remains unavailable. No automated provider refund API is called.


### Phase 4: webhook and settlement recovery

- Added `POST /api/cron/xdigitex-recovery`, protected by a minimum-32-character `CRON_SECRET` bearer token and disabled on Preview deployments.
- The worker obtains a bounded batch through a service-role-only database claim RPC. Claims use row locks with `SKIP LOCKED` and unique claim tokens, preventing overlapping workers from settling the same event concurrently. It retries local payment lookup, authenticated provider status verification, amount/currency/reference checks, and the existing atomic settlement RPC.
- Provider webhook JSON is never treated as payment proof. The worker queries the authenticated XDigi status endpoint before settlement.
- Repeated settlement calls remain safe through the existing provider-specific atomic/idempotent settlement functions. Transient failures use exponential backoff (starting at one minute and capped at six hours), with a maximum of eight claims. Stale claims can be reclaimed after ten minutes if a worker exits unexpectedly. Exhausted events enter `dead_lettered` for manual reconciliation; mismatched provider data is permanently rejected.
- Add `CRON_SECRET` to the Production environment before enabling a scheduler. Configure a scheduler to POST to `/api/cron/xdigitex-recovery` with `Authorization: Bearer <CRON_SECRET>`. Start with a conservative interval (for example every 5 minutes) and monitor response summaries and server logs. Do not invoke this endpoint from a browser.
- Added `20261208123000_xdigitex_recovery_queue_index.sql` and `20261208124000_xdigitex_recovery_claims_and_backoff.sql` for due-event indexing, exclusive claims, retry scheduling, stale-claim recovery, and dead-letter handling. Both migrations are branch-only and not applied.
- Added the Founder-only `/founder/xdigitex-recovery` exception desk. Founders can inspect rejected/dead-lettered events without exposing raw webhook payloads, and may requeue only dead-lettered events after entering a review note. Provider mismatches remain read-only and cannot be blindly retried.
- Recovery has not been run against live transactions. Workflow tests and scheduler activation remain deferred until the agreed final test/release stage.


### No-Return, Limited-Refund Policy (launch rule)

- Purchases are final and non-returnable once successfully completed and correctly delivered. Change of mind, non-use, dissatisfaction with correctly delivered content, incomplete courses, unused membership time, and failure to use an active benefit are not refund grounds.
- Exceptional review is limited to verified duplicate payments, Academy-side non-delivery, verified Academy billing/technical errors, Academy cancellation without a suitable alternative, or circumstances where applicable law requires a remedy.
- The student request flow requires the customer to select an exception category, explain the facts, upload original payment proof, and acknowledge policy version `2026-12-08-v1`. The server validates the category and the database records the policy version and acknowledgement timestamp.
- The exception category is a customer claim, not an automatic eligibility decision. The Founder must verify the facts, delivery/access records and payment evidence before approval.
- Refund approval authority is Founder-only at launch. The Founder API already enforces the founder role; the finance desk is the only interface for fee verification, approval and recording manual provider transfers. Delegation is not enabled.
- The migration `20261208130000_no_return_limited_refund_policy.sql` adds exception/policy acknowledgement fields and replaces the earlier request RPC so a request cannot be created without an allowed exception category and current policy version.
- The public policy is available at `/refund-policy` and referenced from Terms and Conditions. This policy remains subject to mandatory consumer rights and should receive Kenyan legal review before public launch.
