# LeeTec provider adapter — integration design

## Scope

This branch introduces an isolated server-side LeeTec client. It does not change the active Daraja routes, provider settings, payment settlement functions, database schema, production environment, or production deployment.

The existing Academy payment ledger remains authoritative. LeeTec is only a collection provider.

## Documentation-derived contract

Source: saved public page at https://leetec.online/docs (captured 6 December 2026).

- Base URL: https://leetec.online
- Authentication: `Authorization: Bearer <API key>`; the key is server-side only.
- Initiate: `POST /api/v1/stkpush`
- Request fields: `phoneNumber`, positive whole-KES `amount` (maximum 1,500,000), `accountReference`, optional active payout-method `tillId`, and stable `requestId`.
- Idempotency: `Idempotency-Key` is an alternative to `requestId`; when both are supplied, they must match.
- Status: `GET /api/v1/transactions/status?requestId=...`
- Provider statuses: `PENDING`, `SUCCESS`, `FAILED`, `CANCELLED`, `MANUAL_REVIEW`.
- `MANUAL_REVIEW` must be retained for staff reconciliation and must not trigger another payment.
- Webhooks are optional. Their documented headers are `X-LeeTec-Event`, `X-LeeTec-Delivery`, and `X-LeeTec-Signature`; signature is HMAC-SHA256 over the exact raw request body, prefixed with `sha256=`.
- LeeTec documents 500/502 uncertain outcomes and instructs callers to check status/history and reuse the same request ID, never mint a new ID for the same uncertain payment.
- The documentation's live test sends a real production M-Pesa prompt. It is not used by this implementation or its validation.

## Adapter behavior

`src/lib/payments/providers/leetec.ts`:

1. Requires `LEETEC_API_KEY`; defaults the base URL to the documented LeeTec host and rejects non-HTTPS or unexpected hosts.
2. Reuses the Academy payment UUID as both `requestId` and `Idempotency-Key`. Retries therefore refer to the same provider request.
3. Validates Kenyan phone numbers using the existing normalization helper and enforces whole-KES amount limits.
4. Treats network errors, malformed responses, HTTP 500/502, and provider `paymentRequestSent: null` as uncertain. The caller must hold the payment and query by the same request ID.
5. Maps provider status into an internal normalized status. `MANUAL_REVIEW` remains non-terminal.
6. Does not settle payments, create ledger entries, activate enrolments, or grant entitlements.

## Required before route wiring

The docs show only a minimal pending status response and a minimal history success example. They do not guarantee that the status endpoint returns all of the following on a successful payment: exact amount, M-Pesa receipt, account reference, payer phone, and a finality indicator. The documented webhook example includes amount, receipt, account reference, checkout request ID, and status, but the webhook secret must be created in the LeeTec workspace and the real payload must be verified.

Before wiring the provider into checkout or settlement, obtain and verify:

- LeeTec legal entity, support contact, commercial terms, fee schedule, wallet reservation/refund behavior, and payout-method ownership.
- A dedicated test/sandbox environment or a written non-production test procedure. The docs' live test is real-money capable.
- A real, redacted successful status response and webhook payload, including receipt, amount, account reference, phone/checkout reference, and event ID.
- Webhook signing-secret lifecycle, rotation and delivery retry behavior.
- Whether payout method routing can support the Academy's actual settlement model (Academy-owned courses, 30/70 instructor commission, and institutional merchant settlement).

## Planned integration sequence

1. Add provider selection behind the existing payment-provider configuration without changing the default Daraja path.
2. Persist the LeeTec `requestId` on the payment row before any retry can be initiated; retain the provider's checkout reference separately.
3. Add a dedicated durable LeeTec webhook inbox with a unique constraint on `X-LeeTec-Delivery`; verify HMAC against the raw body before inserting.
4. Add a database settlement function that locks the payment row and validates provider, internal order reference, exact amount, receipt, and permitted lifecycle transition. It must be idempotent and preserve existing ledger rules.
5. Use status polling only for reconciliation unless the response carries sufficient verified settlement evidence. Never settle from `SUCCESS` alone if required receipt/amount/reference evidence is absent.
6. Test against a provider-approved sandbox or isolated fixtures, including duplicate webhooks, replay, timeout, 500/502, `MANUAL_REVIEW`, mismatched amount/reference, and concurrent checkout attempts.
7. Keep Daraja active as the default until all acceptance and commercial gates pass. Do not merge or deploy this adapter until separately reviewed and approved.

## Environment variables (not configured here)

- `LEETEC_API_KEY` — secret API key, server-only.
- `LEETEC_BASE_URL` — optional; defaults to `https://leetec.online`.
- `LEETEC_PAYOUT_METHOD_ID` — optional numeric active payout-method ID.

No credentials have been requested, generated, stored, or printed.


## Webhook validation foundation

The branch also contains `src/lib/payments/providers/leetec-webhook.ts`, which:

- Verifies `X-LeeTec-Signature` as `sha256=<hex>` HMAC-SHA256 over the exact raw request bytes using `LEETEC_WEBHOOK_SECRET`.
- Uses timing-safe comparison and rejects empty or oversized bodies.
- Validates that `X-LeeTec-Delivery` exactly matches envelope `id`, and `X-LeeTec-Event` exactly matches envelope `event`.
- Validates the documented `data` fields and requires a receipt for `payment.success`.
- Does not write to the database, acknowledge a webhook, settle a payment, or grant access.

The webhook is intentionally not exposed as a public route yet. The next required step is a dedicated durable inbox with a unique constraint on delivery ID and a controlled replay/settlement function. A database migration must be generated and reviewed before adding that route. Until then, the provider's documented status endpoint is the available reconciliation mechanism; it must not be used to grant access unless the returned evidence includes the exact amount, receipt, and Academy order reference.

## Additional fail-closed behavior

- Only `paymentRequestSent: false` is treated as proof that LeeTec did not send a prompt.
- `paymentRequestSent: null`, a missing flag, network failures, malformed responses, and uncertain provider errors remain held for reconciliation.
- A status response is considered terminal only when LeeTec explicitly returns `final: true`; `MANUAL_REVIEW` remains an internal manual-review state even though LeeTec labels it a final provider status.
