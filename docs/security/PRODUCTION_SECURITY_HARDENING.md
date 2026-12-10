# Spark Stack Academy — Security Hardening

## Scope

This branch applies a first production-hardening pass without changing production data, secrets, Supabase settings, or the live deployment. The branch is isolated from `main`; no merge or production deployment is authorized by this work.

## Implemented

- Add baseline HTTP response headers: content-type sniffing protection, clickjacking protection, strict referrer policy, restricted browser permissions, and HSTS.
- Registration: validate a supplied Origin header, enforce the 16 KiB body limit while streaming (including requests without Content-Length), and apply persistent IP-based throttling using the existing database-backed authentication-attempt reservation mechanism.
- Avatar uploads: authenticate before reading multipart data, validate same-origin requests, enforce the 1.1 MB request limit while streaming, enforce a 999,999-byte file limit, validate JPEG/PNG/WebP signatures, and constrain return paths to known same-origin profile pages.
- Xdigitex webhook ingress: bound JSON payload size, require JSON content type, reject non-object JSON, and use the existing durable idempotent inbox. Callback data remains untrusted; the server independently checks provider payment status, reference, amount, and KES currency before atomic settlement.
- Add a high-severity dependency audit to GitHub Actions.
- Pin patched transitive versions of `@grpc/grpc-js`, `postcss`, and `uuid`. A prior CI run reported zero vulnerabilities after these overrides.
- Restrict the `department_manager` role to assigned-department directory read access until all department-owned API queries can enforce department-level scoping.
- Review the Supabase database posture without executing production DDL. All inspected public tables had RLS enabled; no permissive policies were added.

## Xdigitex callback authentication

The current callback handler does not verify a provider-signed callback header because the official Xdigitex signing contract has not yet been confirmed. It treats callback data as an untrusted notification and independently fetches payment status using the server-side API credential, then checks status, reference, amount, and KES currency before settlement.

The provider has been asked to confirm exact signature/token headers, signing algorithm and canonical payload, secret provisioning/rotation, timestamp or nonce replay protection, callback IP ranges, retry behavior, and the official transaction-verification contract. Do not invent a header, signature scheme, or allowlist.

## Database posture

- All inspected public tables have RLS enabled. Tables without policies are deny-by-default for ordinary Supabase API roles.
- Server routes use the service-role client, which bypasses RLS; route-level authentication, role checks, and tenant/resource ownership checks remain essential.
- Supabase Security Advisor previously reported no critical findings and one warning: `pg_net` is installed in the public schema. The Supabase-managed `issue_pg_net_access` event trigger explicitly references schema `net`; relocating the extension without coordinated managed-trigger changes could break grants. The extension was left untouched.
- No production migrations or database mutations were executed.

## Deliberately not enabled

A strict Content Security Policy was not added. The Next.js app's inline scripts and Firebase/Supabase/payment dependencies need a nonce-aware policy and browser compatibility testing. A report-only CSP still needs to be designed after collecting actual script/connect origins. A guessed policy could break authentication, checkout, or portal navigation.

## Outstanding release gates

1. **Final CI:** the latest changes to streamed request-body limits are running through the full GitHub validation workflow. The prior head passed the validation workflow, but the new head must pass independently.
2. **Dependency reproducibility:** the repository has no committed npm lockfile. CI currently uses `npm install`; generate and commit a reviewed `package-lock.json`, then switch CI to `npm ci` before treating dependency resolution as reproducible. This was not generated in the restricted execution environment.
3. **Adversarial runtime tests:** add and run tests for wrong-role requests, cross-institution resource IDs, department-manager boundaries, registration throttling/lockout, avatar upload abuse, and webhook replay/flood/race behavior. Existing CI payment integration tests do not replace these route-level tests.
4. **Xdigitex:** obtain the provider's written callback authentication contract and implement only the documented behavior.
5. **CSP:** collect actual origins, introduce report-only CSP, inspect browser reports, and only then consider enforcement.
6. **Department manager:** keep management permissions restricted until each affected resource query is department-scoped and covered by tests.
7. **Release approval:** merge and deploy only after all applicable gates pass and the user explicitly authorizes release.

## Safety boundaries

- No production database mutation or migration was run.
- No production secrets or provider credentials were read, changed, or rotated.
- No production deployment was triggered by this work.
- The pull request remains a draft and must not be merged without explicit release approval.
