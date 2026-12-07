# Xdigitex payment integration

## Current milestone

The feature branch contains:

- A server-only Xdigitex API client in `src/lib/payments/xdigitex.ts` for `card` and `mobile` initiation and authenticated status lookup.
- A server environment-variable contract for the API key; the key is never exposed to browser code.
- A durable, service-role-only `xdigitex_webhook_inbox` table with event deduplication, retry state, and reference indexing.
- Xdigitex registered as disabled in commercial provider settings.
- An atomic `process_xdigitex_payment` settlement function for course, membership, assessment, certificate, certificate replacement, and institution subscription order types. It selects only `provider='xdigitex'` transactions, checks the stored amount/reference, keeps Xdigitex's provider reference out of the M-Pesa receipt field, and preserves the existing Academy fulfilment and 30/70 commission rules.
- A webhook receiver that validates the authenticated Xdigitex status response against the local transaction and then invokes the atomic settlement function.
- Student checkout and status routes for course purchases and Premium memberships, with a student-facing card/mobile selector and a card return-status page.

The webhook itself is untrusted. Only the authenticated status response is passed to settlement. Verification Plus and digital-product fulfilment are intentionally excluded until their dedicated M-Pesa-specific routines are made provider-neutral; those order types are rejected for reconciliation rather than falsely fulfilled.

## Activation status

Xdigitex remains disabled. No checkout route calls this client yet, and no transaction can be marked paid by this module. Historical Daraja transactions and their existing settlement functions remain unchanged.

## Provider documentation constraints

The supplied Xdigitex documentation lists `payment.completed` and `payment.failed` webhook events but does not document a webhook signature, shared secret, or signing algorithm. Webhook payloads must therefore be treated as untrusted notifications. The server must query the authenticated status endpoint and validate the returned reference, amount, and currency against the original transaction before settlement.

The fee schedule is not sufficiently consistent to hard-code: the documentation describes a flat fee, while its examples show different fee percentages for card and mobile money. The displayed fee/net values must be reconciled with the merchant dashboard and settlement statements before accounting logic is finalized.

The documentation states that card charges in USD or other supported currencies are converted to KES at initiation, with an example conversion rate. The Academy must persist the actual provider-returned charge amount and currency rather than hard-code that example rate.

## Merchant readiness

The captured merchant dashboard showed KYC as `Pending Review`. Live payments must remain disabled until Xdigitex confirms merchant approval, settlement timing, fee schedule, supported currencies, and refund/reversal procedures. No API key has been configured in Vercel.

## Webhook and settlement behaviour

The route accepts only the documented completed/failed event names, stores the notification in the durable inbox, finds the matching local Xdigitex transaction, and fetches the authenticated provider status. It checks the provider reference, final status, amount, and KES currency against the local transaction before calling `process_xdigitex_payment`. Settlement is atomic with order fulfilment. Duplicate deliveries return the existing terminal payment state without duplicating fulfilment. Unmatched references remain in `waiting_for_payment` for a later webhook retry. The provider docs do not specify signed webhooks, so the route does not claim webhook authenticity.

The settlement function is deliberately limited to order types whose fulfilment was safely ported. Verification Plus and digital-product orders are not yet supported by Xdigitex and must not be offered through Xdigitex until their provider-specific routines are generalized.\n\n## Remaining implementation

1. Add secure card/mobile checkout routes for remaining order types, including server-owned pricing, profile identity, idempotency and persisted provider references. Course and Premium membership checkout routes are now implemented.
2. Add the student-facing payment-method selection UI and extend checkout coverage to the remaining order types.
3. Generalize Verification Plus and digital-product settlement without changing historical Daraja transactions.
4. Add idempotency, amount/currency/reference validation and automated tests for all supported paths.
5. Run end-to-end test payments and validate fulfilment, fee/net accounting and refunds.
6. Enable only after merchant approval and confirmed commercial terms.
\n\n## Required server configuration\n\nSet `APP_BASE_URL` to the canonical HTTPS production origin. The checkout route uses it to construct the browser return and webhook URLs; it never trusts the incoming Host header. Keep `XDIGITEX_API_KEY` server-only.\n