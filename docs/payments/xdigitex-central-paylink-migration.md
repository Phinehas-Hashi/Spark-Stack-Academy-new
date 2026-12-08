# XDigi Central Pay Link Migration

## Decision

Spark Stack Academy will use the Founder-provided reusable, open-amount XDigi checkout URL:

`https://pay.xdigitex.space/pay/QFYr3S8sbV`

Customers choose an available payment method on XDigi checkout, enter the amount calculated by the Academy, complete payment, and receive the provider receipt by email. Collections are directed to the Founder-created XDigi wallet.

## Safety model

The hosted checkout redirect, customer screenshot, emailed receipt, and customer-entered transaction ID are evidence only. None of these may directly activate an Academy entitlement.

The Academy must create a pending local order before sending the customer to XDigi. The local record stores the expected KES amount, currency, payer, order type, order-specific metadata, and an immutable internal order reference.

The customer returns to the Academy and submits the XDigi transaction ID and receipt evidence. The submission is linked to the exact pending local order. Duplicate transaction IDs must be rejected across all claims.

## Verification and fulfilment

1. Prefer authenticated XDigi API verification if XDigi confirms that Pay Link transactions appear in the documented `GET /payments` and `GET /payments/{reference}/status` resources, and supplies the exact reference semantics for Pay Link transactions.
2. Until that is confirmed, route claims to a Founder-only manual reconciliation queue. The reviewer checks the transaction in the XDigi merchant dashboard and records the decision and evidence source.
3. Verify the transaction ID, completed status, KES currency, gross/received amount and relevant fee information against the local order. Do not match by amount alone.
4. Only a verified payment can call the existing atomic order-specific fulfilment routines.
5. Persist reviewer identity, timestamps, evidence storage path, transaction ID, verification result and audit event.
6. If the payment cannot be uniquely matched, leave the order pending and request further information. Never grant access on an unverified receipt.

## Implementation boundaries

- Route Academy-owned standard and service checkout through the central hosted link, after a pending Academy payment record is created.
- Hide/replace customer-facing Academy M-Pesa STK flows and block new direct Daraja STK initiation by default with `XDIGITEX_CENTRAL_PAYLINK_ONLY`; retain callback/status handlers for historical in-flight M-Pesa transactions.
- Preserve the institution-owned course direct-merchant settlement flow as a separate destination: those proceeds belong to the institution rather than the Academy wallet. This remains an explicit business-model exception unless the Founder changes it.
- Preserve existing M-Pesa/Daraja code and all existing product-specific settlement routines.
- Preserve historical direct-XDigi transactions and their current webhook/status handling until reconciled.
- Do not change production provider settings, deploy, apply migrations to production, or initiate real customer charges as part of this branch.
- Keep automated refunds disabled and the existing Founder-reviewed manual refund policy unchanged.
- Do not automate the undocumented dashboard form POST route.

## Implemented branch components\n\nThe feature branch now includes an additive reconciliation migration, a private receipt bucket, a customer claim/status API, a Founder-only reconciliation API and desk, and central Pay Link checkout UI for standard and service purchases. The checkout creates a pending Academy payment row and a matching claim before showing the hosted Pay Link. The customer submits the XDigi transaction ID and emailed receipt. The Founder checks the exact transaction in XDigi merchant transaction history, confirms completed status, KES currency and exact amount, and approves through an atomic database function that invokes the existing order-specific fulfilment function.\n\nThe customer receipt and transaction ID are not sufficient on their own to approve payment. The Founder attestation is captured in the audit log. The uploaded receipt is private and available only to authorized server-side review. Duplicate transaction IDs are prevented across Pay Link claims and checked against historical provider references.\n\n## Provider contract gate

The current XDigi API documentation snapshot documents:
- Base URL: `https://pay.xdigitex.space/api`
- `X-API-Key` authentication
- `POST /payments/initiate`
- `GET /payments/{reference}/status`
- `GET /payments`
- `GET /balance`
- `GET /withdrawals` and `POST /withdrawals`
- `GET /gateways`

It does not define the Pay Link transaction reference mapping, a Pay Link-specific transaction lookup, a Pay Link webhook schema, or an API field that associates an incoming transaction with the supplied shared link. The existing `/payments/{reference}/status` contract must not be assumed to accept a customer-visible receipt number until XDigi confirms it.

The dashboard's Pay Link creation form is a session-based form and is not a documented public API. Do not automate it.

## Required tests before release

- Pending order created with server-calculated amount and correct payer/order association.
- Correct amount and currency verified.
- Wrong amount, wrong currency, failed, pending, duplicated, malformed and already-claimed transaction IDs rejected.
- Receipt uploads stored privately with MIME/signature and size validation.
- Customer cannot access another customer's order or evidence.
- Founder-only review authorization and immutable audit trail.
- Concurrent submissions/reviews cannot settle the same order twice.
- Every existing order type fulfils through its existing atomic settlement routine.
- No access granted before verification.
- Existing direct-XDigi in-flight payments and Daraja payments remain unaffected.
- Refund workflow remains manual-only.

## Release sequence

Feature branch implementation -> local/type/lint/build checks -> GitHub workflow -> review -> explicit Founder approval -> separately approved database migration -> production deployment. No production or live payment changes before verification and explicit release approval.
