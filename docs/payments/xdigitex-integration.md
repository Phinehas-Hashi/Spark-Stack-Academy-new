# Xdigitex payment integration

## Current milestone

The feature branch contains:

- A server-only Xdigitex API client in `src/lib/payments/xdigitex.ts` for `card` and `mobile` initiation and authenticated status lookup.
- A server environment-variable contract for the API key; the key is never exposed to browser code.
- A durable, service-role-only `xdigitex_webhook_inbox` table with event deduplication, retry state, and reference indexing.
- Xdigitex registered as disabled in commercial provider settings.

The inbox records provider notifications only. It does not mark payments paid or trigger fulfilment. The webhook handler must query the authenticated provider status endpoint before any settlement action.

## Activation status

Xdigitex remains disabled. No checkout route calls this client yet, and no transaction can be marked paid by this module. Historical Daraja transactions and their existing settlement functions remain unchanged.

## Provider documentation constraints

The supplied Xdigitex documentation lists `payment.completed` and `payment.failed` webhook events but does not document a webhook signature, shared secret, or signing algorithm. Webhook payloads must therefore be treated as untrusted notifications. The server must query the authenticated status endpoint and validate the returned reference, amount, and currency against the original transaction before settlement.

The fee schedule is not sufficiently consistent to hard-code: the documentation describes a flat fee, while its examples show different fee percentages for card and mobile money. The displayed fee/net values must be reconciled with the merchant dashboard and settlement statements before accounting logic is finalized.

The documentation states that card charges in USD or other supported currencies are converted to KES at initiation, with an example conversion rate. The Academy must persist the actual provider-returned charge amount and currency rather than hard-code that example rate.

## Merchant readiness

The captured merchant dashboard showed KYC as `Pending Review`. Live payments must remain disabled until Xdigitex confirms merchant approval, settlement timing, fee schedule, supported currencies, and refund/reversal procedures.

## Webhook receiver milestone\n\nThe server route at `src/app/api/payments/xdigitex/webhook/route.ts` accepts only the documented completed/failed event names, stores the notification in the durable inbox, finds the matching local Xdigitex transaction, and fetches the authenticated provider status. It checks the provider reference, completed/failed status, amount, and KES currency against the local transaction before marking the inbox row `verified`. An unmatched reference remains in `waiting_for_payment` for later replay. The route returns `verified_pending_settlement`; it deliberately does not update the payment transaction to succeeded/failed or grant access. The provider docs do not specify signed webhooks, so the route does not claim webhook authenticity.\n\n## Remaining implementation

1. Build provider-neutral transaction initiation and status workflows.
2. Implement the webhook receiver and replay worker using the durable inbox.
3. Generalize settlement dispatch without changing historical Daraja transactions or existing fulfilment guarantees.
4. Adapt course, membership, digital product, assessment, certificate, institution subscription, and Spark Verified Plus checkout flows.
5. Add idempotency, amount/currency/reference validation, reconciliation and automated tests.
6. Run end-to-end test payments and validate all fulfilment paths.
7. Enable only after merchant approval and confirmed commercial terms.
