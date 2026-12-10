# Spark Stack Academy — Security Hardening

## Scope

This branch applies a first production-hardening pass without changing production data, secrets, Supabase settings, or the live deployment.

## Changes in this branch

- Add baseline HTTP response headers: content-type sniffing protection, clickjacking protection, strict referrer policy, restricted browser permissions, and HSTS.
- Add same-origin validation when a registration Origin header is supplied, reject oversized registration payloads, and apply the existing database-backed authentication attempt reservation mechanism to registration attempts.
- Authenticate avatar requests before parsing multipart form data, enforce request and file size limits, validate image signatures, and constrain post-upload redirects to same-origin profile paths.
- Bound Xdigitex webhook body size, require JSON content type, and reject non-object JSON before persisting webhook deliveries.
- Add a high-severity dependency audit to the GitHub validation workflow.
- Pin patched transitive versions of `@grpc/grpc-js`, `postcss`, and `uuid`. The first audit run found 14 advisories (five high); the next run confirmed the dependency audit passed with these compatible overrides. Full type-check and lint also passed on that run.
- Restrict the department_manager role to department-directory read access, and scope that directory to the member's assigned department. Other department-manager capabilities are intentionally disabled until each affected API query can be safely scoped by department.

## Payment callback verification

The current Xdigitex callback handler does not verify a provider-signed callback header. The handler instead treats callback data as an untrusted notification and independently fetches the payment status using the server-side Xdigitex API credential, then checks status, reference, amount, and KES currency before invoking the atomic settlement RPC. No undocumented signature header or signing algorithm has been invented.

Before adding signature verification or provider-IP allowlisting, confirm the current Xdigitex callback security contract with the provider. The callback route still needs edge-level abuse controls because a valid provider signature/IP allowlist contract was not available in the repository.

## Database posture

- All inspected public tables have RLS enabled. Tables without policies are deny-by-default for ordinary Supabase API roles; do not add broad policies just to clear an advisor warning.
- The application uses the service-role client in server routes, which bypasses RLS. Authorization and tenant/resource ownership checks in every service-role route remain essential.
- Supabase Security Advisor previously reported no critical findings and one warning: pg_net is installed in the public schema. Moving it requires checking extension dependencies and supported schema relocation first; no production database DDL is included in this branch.
- No production migrations or database mutations were executed.

## Deliberately not enabled

A strict Content Security Policy was not added. The Next.js app's current inline script and third-party Firebase/Supabase/payment dependencies need a nonce-aware CSP design and browser testing. Enabling a guessed strict policy could break authentication, checkout, or portal navigation. A report-only CSP should be introduced after collecting the actual script/connect origins.

## Remaining verification before release

1. Run full GitHub CI and address any failures, including dependency audit findings.
2. Test registration throttling, origin rejection, payload limits, avatar authorization, file validation, and safe redirects.
3. Test Xdigitex duplicate/replayed callbacks and checkout-to-webhook race handling against the isolated integration database.
4. Complete route-by-route authorization and cross-institution ownership review across all API routes, with particular attention to department scoping and Founder/Admin operations. A source-level pass found authentication/authorization guards on the protected routes reviewed; the three unguarded routes identified are the intentionally public certificate verification, public academy profile, and portal availability endpoints. This is a static source review, not a substitute for adversarial runtime tests.
5. Add runtime tests for wrong-role requests, cross-institution resource IDs, department-manager access boundaries, registration lockout behavior, avatar upload abuse, and webhook replay/flood scenarios.
5. Confirm Xdigitex callback signing/IP controls with the provider and implement only against documented provider behavior.
6. Review pg_net relocation and any CSP rollout separately.
7. Merge and deploy only after CI, application tests, and explicit release approval.
