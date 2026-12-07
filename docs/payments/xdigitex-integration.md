# Xdigitex payment integration

## Current milestone

The server-only Xdigitex API client is available in `src/lib/payments/xdigitex.ts`. It supports:

- `POST /payments/initiate` with `card` or `mobile` gateway.
- `GET /payments/{reference}/status`.
- API-key authentication through the server-only `X-API-Key` header.
- HTTPS-only API and callback URLs.
- Strict provider reference and status validation.

## Activation status

Xdigitex remains disabled. No checkout route calls this client yet, and no transaction can be marked paid by this module. The provider must not be enabled until settlement and fulfilment are connected to every supported order type and independently verified.

## Provider documentation constraints

The supplied Xdigitex documentation lists `payment.completed` and `payment.failed` webhook events but does not document a webhook signature, shared secret, or signing algorithm. Webhook payloads must therefore be treated as untrusted notifications. The server must query the authenticated status endpoint and validate the returned reference, amount, and currency against the original transaction before settlement.

The fee schedule is not sufficiently consistent to hard-code: the documentation describes a flat fee, while its examples show different fee percentages for card and mobile money. The displayed fee/net values must be reconciled with the merchant dashboard and settlement statements before accounting logic is finalized.

The documentation states that card charges in USD or other supported currencies are converted to KES at initiation, with an example conversion rate. The Academy must persist the actual provider-returned charge amount and currency rather than hard-code that example rate.

## Merchant readiness

The captured merchant dashboard showed KYC as `Pending Review`. Live payments must remain disabled until Xdigitex confirms merchant approval, settlement timing, fee schedule, supported currencies, and refund/reversal procedures.

## Required next milestone

1. Add a provider-neutral transaction initiation and status workflow.
2. Add durable Xdigitex webhook inbox and replay.
3. Generalize settlement dispatch without changing historical Daraja transactions.
4. Adapt course, membership, digital product, assessment, certificate, institution subscription, and Spark Verified Plus checkout flows.
5. Add idempotency, amount/currency/reference validation, reconciliation and tests.
6. Enable only after sandbox/test transactions and all fulfilment paths pass.
