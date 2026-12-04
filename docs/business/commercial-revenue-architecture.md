# Spark Stack Academy — Commercial Revenue Architecture

**Specification:** Business Model v2.0  
**Status:** Proposed; Founder-governed  
**Currency:** KES (KSh)

## Official revenue streams

| Key | Revenue stream | Segment | Phase |
|---|---|---|---|
| individual_course_sales | Individual course sales | B2C | Core |
| premium_learner_memberships | Premium learner memberships | B2C | Core |
| assessments_examinations | Assessments and examinations | B2C | Core |
| certificates_verification | Certificates and verification | B2C | Core |
| institution_subscriptions | Institution subscriptions | B2B | Core |
| corporate_training_contracts | Corporate training contracts | B2B | Growth |
| enterprise_services_integrations | Enterprise services and integrations | B2B | Growth |
| learning_technology_licensing | Learning technology licensing | SaaS | Growth |
| digital_learning_marketplace | Digital learning marketplace | B2C | Growth |
| events_workshops_bootcamps | Events, workshops and bootcamps | B2C | Growth |
| employer_recruitment_partnerships | Employer and recruitment partnerships | B2B2C | Expansion |
| sponsorships_grants | Sponsorships and grants | B2B2C | Expansion |

## Commercial governance

- Every stream is registered as proposed and disabled.
- Founder approval is required before a stream can be activated.
- Approval and activation are separate actions.
- Every status transition is recorded in the commercial approval history and application audit log.
- Prices, subscription plan limits, marketplace commissions, assessment charges, certificate charges, event prices and institution fees remain subject to explicit Founder approval.
- The proposed 2% institution transaction fee is not approved and must remain disabled. Its current applied rate is 0%.
- Institution-owned course payments must settle directly to the institution's configured merchant account. The Academy must not recognise the institution's gross proceeds as Academy revenue.
- Independent instructor course split remains 25% Academy / 75% instructor, preserving historical transaction snapshots.
- Institution trial duration remains 14 days and must not restart at institution approval.
- No client portal may directly modify financial balances. All money movement must be recorded through trusted server-side payment and ledger workflows.

## Commercial activation lifecycle

`proposed → approved → active → paused`

- **Proposed:** registered in the business model; not commercially active.
- **Approved:** Founder has approved the business stream; it is still not enabled.
- **Active:** Founder has separately activated the stream.
- **Paused:** stream is disabled while retaining its prior approval record.
- **Reopened:** a previously approved stream can be returned to proposed status for reconsideration.

## Financial source of truth

The central financial ledger and verified payment transactions remain authoritative. Each stream must have its own reporting classification, with gross transaction value distinguished from Academy-recognised revenue, instructor payables, institution payables, refunds, chargebacks, fees, taxes and operating expenses.

## Implementation phases

1. Core: course sales, premium memberships, assessments, certificates, institution subscriptions.
2. Growth: corporate contracts, enterprise services, learning technology licensing, digital marketplace, events and bootcamps.
3. Expansion: employer/recruitment partnerships, sponsorships and grants.

A stream's activation does not itself approve any price, fee, contract, commission or payment-provider configuration. Those controls remain separate and Founder-governed.


## Implemented financial integration — December 2026

- The central `financial_ledger_entries` journal records payment-clearing debits and Academy revenue / instructor payable credits for verified M-Pesa course and Premium membership payments.
- The journal is append-only. Corrections must be recorded as additional journal entries rather than editing posted lines.
- Each payment stores its revenue stream classification and, for instructor course sales, the commission-rate snapshot used at settlement.
- Course payment settlement continues to create the existing instructor earnings ledger record, preserving the 25% Academy / 75% instructor allocation.
- Premium membership payment settlement creates the learner entitlement and posts Academy membership revenue in the same database transaction.
- Course and Premium checkout routes require the matching revenue stream to be Founder-approved and activated before initiating a payment.
- Historical successful transactions currently have no records to backfill in this project database; the transaction register is empty at the time of this implementation.
- Institution-owned course checkout remains blocked until the institution's merchant account verification and direct settlement workflow are implemented. No institution transaction fee is applied.
- The proposed 2% institution transaction fee remains disabled, with an applied rate of 0%.

This implementation does not activate any revenue stream, pricing configuration or live payment provider. Provider credentials, sandbox verification, refund/reversal workflows, and institution merchant settlement remain separate launch gates.


## Founder pricing catalogue and paid assessment/certificate implementation — December 2026

- Added a central `commercial_price_catalogue` with separate catalogue keys for Premium monthly/annual membership, standard assessments, proctored examinations, retakes, course completion certificates, certificate verification and replacement.
- New catalogue entries start without an amount and in draft status. The Founder-only pricing API records approval identity, timestamp, reason and a history row for every price update.
- Premium price approvals are mirrored into the existing `platform_pricing` table so the existing Premium checkout continues to use the authoritative approved value.
- Price approval and revenue-stream activation remain separate. Assessment and certificate checkout are blocked unless the matching stream is active and M-Pesa is enabled for the current environment.
- Instructors can designate a quiz as free practice, a paid standard assessment, or a proctored examination. Paid quiz publication requires a current approved catalogue price.
- A verified assessment callback creates an assessment access grant and posts the payment to the central financial journal. Student quiz submission checks the grant and associates each attempt with the grant used.
- A verified certificate payment is accepted only for a completed course enrolment with no previously issued certificate. The callback issues the certificate and posts its revenue in the same database transaction.
- Checkout records the approved price amount and approval timestamp as a payment snapshot. A database settlement guard verifies that the paid amount matches that snapshot, so a later Founder price change does not invalidate a payment already in progress.
- Price catalogue, history and access-grant tables are service-role-only with RLS enabled; browser roles receive no direct table grants.
- No prices have been approved by this implementation and no revenue stream or payment provider has been activated. Existing free practice quizzes remain free.

### Current scope limits

- Proctored exam delivery, identity supervision, scheduling, question banks and anti-cheating controls are not implemented by the paid access switch alone.
- Certificate verification and replacement have catalogue entries but do not yet have their own customer-facing checkout or verification API.
- Assessment retake catalogue pricing is reserved but the current access grant uses the standard assessment or proctored-exam price selected by the quiz.
- Production payment testing remains blocked until M-Pesa credentials, callback verification and Founder stream activation are completed.


## Institution subscriptions and direct merchant settlement — December 2026

- Added institution subscription records with monthly/annual plan snapshots, trial state, billing period, next billing date and last successful payment.
- Added Founder-controlled catalogue keys for monthly and annual institution subscriptions. Approving either price synchronizes the invoice fee catalogue; the legacy fee editor cannot override recurring subscription rates.
- Institution applications start the 14-day trial at provisional onboarding. Approval preserves the trial state; paid subscription callback moves the account to current.
- Founder billing invoices snapshot the approved subscription line amount and billing period. Institution owners/administrators can initiate M-Pesa payment against an issued invoice. The verified callback checks invoice ownership, outstanding amount and institution billing authority before recording the payment, activating the subscription and posting Academy subscription revenue.
- Added institution merchant account registration for M-Pesa Paybill/Till details. Founder verification is required before the details can be used for course checkout.
- Institution-owned course checkout creates an order and displays the institution's verified merchant details and exact amount. The learner pays the institution merchant directly; no Academy payment transaction or Academy clearing/revenue journal is created for that sale.
- Institution finance owners/administrators reconcile the merchant receipt and exact amount against their own merchant statement. Confirmation activates the institution enrolment and is audited. Merchant credentials are not stored by the Academy.
- Institution fee changes are recorded in append-only fee history. Merchant verification, subscription billing and institution order reconciliation are tenant-scoped to an explicit institution ID.

## Refunds, reversals and instructor payouts — December 2026

- Students can request a full or partial refund against their own successful KES payment. The database locks the original payment and reserves outstanding refund requests so cumulative requests cannot exceed the original payment amount.
- Founder finance can approve/reject refund requests and record a provider reference after the external refund has been sent. Completion creates a separate refund transaction and balanced, append-only financial journal entries; original payment and ledger rows are not edited.
- Course refunds allocate the reversal between Academy revenue and the instructor share using the original payment split. If the instructor share was already paid, the accounting records an instructor recovery receivable and reduces future available earnings. A fully refunded course enrolment is marked refunded.
- Instructor payout requests are created atomically from settled instructor earnings, less refund adjustments and all reserved/paid payout requests. Advisory transaction locking prevents concurrent requests from reserving the same earnings.
- Founder payout controls support approval, rejection, processing and reconciliation of a completed provider transfer. A confirmed payout creates a payout transaction and debits instructor payable while crediting provider clearing.
- Refund and payout events, instructor refund adjustments and fee history are append-only. Financial journal entries remain append-only.

### Operational launch gates

- Institution subscription M-Pesa checkout remains blocked until the Founder activates the `institution_subscriptions` revenue stream and M-Pesa is enabled for the current environment.
- Institution-owned course payments are paid directly to the institution merchant. The current reconciliation step is institution finance confirmation against its merchant statement; automated merchant callbacks/provider APIs are not connected yet.
- Refunds and instructor payouts are accounted for only after a provider reference is supplied. Automated M-Pesa B2C payout and provider refund APIs are not connected yet. No money is transferred by the Founder review UI.
- No institution accounts, merchant accounts, subscriptions, institution orders, refund requests or payout events existed in the database at the time of this implementation. No commercial prices or revenue streams were activated by this work.


## Certificate authenticity and replacement — December 2026

- Every issued certificate receives a unique, high-entropy verification code in addition to its human-readable certificate number.
- The public verification page at `/verify-certificate` checks the current Academy certificate register and returns a minimal credential result: active/revoked/replaced state, learner display name, course, issue date and certificate number.
- A replaced credential's previous number and verification code are retained in a restricted historical register. The old code resolves to a clear replaced result and points to the current certificate number; it cannot be mistaken for an active credential.
- Students can request a replacement from their certificate record and provide a reason. The request is tied to the student's own certificate. Payment is available only when the Founder approves the `certificate_replacement` catalogue price and activates the `certificates_verification` revenue stream.
- M-Pesa replacement checkout snapshots the approved price. A successful, validated callback creates a separate financial ledger posting, records the previous certificate code as replaced, and rotates the certificate number and verification code. The original certificate record remains the current credential record, preserving the one-certificate-per-completed-enrolment rule.
- Replacement requests and historical verification codes are held in RLS-enabled, service-role-only tables. Partial unique indexes prevent multiple open requests or concurrent pending payments for the same certificate replacement. The public verification endpoint returns only the credential fields required for authenticity checks.

### Certificate workflow launch gates

- No certificate verification or replacement prices have been approved. The certificate revenue stream remains proposed and disabled; therefore replacement checkout is unavailable until Founder action.
- Public verification is a basic authenticity lookup and is not a paid employer due-diligence report or API subscription.
- Revocation administration, institution-issued credential signing, downloadable signed PDF/QR issuance, external employer API keys, verification request analytics and automated fraud scoring remain future work.
- No certificate or replacement payment has been completed in the M-Pesa sandbox. Callback and ledger integration still requires a controlled end-to-end sandbox test before production activation.
