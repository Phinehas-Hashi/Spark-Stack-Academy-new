# Spark Stack Academy — Platform Quality & Production Readiness Audit

**Audit date:** 7 December 2026  
**Scope:** Repository structure, portal navigation, application resilience, Supabase advisor output, payment-provider readiness and automated validation.

## 1. Repository inventory

The audited branch contains 102 Next.js page routes and 98 API route handlers. Portal page routes include Student, Instructor, Admin, Founder and the Institution route group. The repository contains SQL integration scripts for selected payment workflows, but no dedicated TypeScript/React unit-test or browser end-to-end test suite was found in the source inventory.

The existing GitHub validation workflow runs TypeScript, ESLint, a Next.js production build, Deno type-checking for the Spark Verified retention function, SQL syntax validation, payment callback/settlement integration checks and concurrent checkout guard tests.

## 2. Portal access boundary review

The five portal layouts were inspected. Founder, Student, Instructor, Admin and Institution layouts all call the server-side role guard before rendering their shell, and each is wrapped in the relevant portal maintenance gate. Student, Instructor, Admin and Institution also use the Academy service gate. This is a positive structural control, but it does not replace endpoint-by-endpoint authorization checks or cross-role negative tests for the 98 API handlers.

## 3. Changes made in this phase

- Added a shared application error boundary with a safe retry action and a root-level fatal error screen.
- Added a global loading skeleton with accessible loading semantics.
- Made Founder sidebar groups collapsible; the group containing the current route is expanded automatically.
- Collapsed the long maintenance-window history behind an expandable summary while leaving maintenance scheduling and its safeguards visible.
- Grouped the secondary revenue-stream breakdown and related destinations on the Founder monetization page behind expandable sections. Executive figures remain visible.
- Updated the Founder payments page to show both M-Pesa and Xdigitex provider readiness from the existing provider configuration, without exposing credentials.

These are presentation and resilience changes. Existing API routes, forms, permissions and database operations were not intentionally changed by the Founder layout adjustments.

## 4. Supabase advisor findings

The connected production project was inspected read-only. No database schema, RLS policy, grant or extension changes were applied during this audit.

### Security

- 77 tables are reported by the advisor as having RLS enabled and no policies. This is an INFO finding, not proof of public data exposure; RLS without policies denies row access by default.
- 39 of those tables still have table privileges granted to both `anon` and `authenticated`. Because the inspected tables have RLS enabled and zero policies, those grants do not by themselves bypass RLS. They are nevertheless broader than necessary for tables intended to be server-role-only and should be reconciled against all direct browser Supabase calls before any revoke migration is applied.
- One WARN finding reports `pg_net` installed in the `public` schema (version 0.20.4). Relocation was not attempted because extension dependencies and scheduled/network jobs must be checked first.
- No blanket policies were added. A permissive policy across profiles, enrolments, payments, messages, assessments or financial tables would be unsafe.

### Performance

- 95 foreign-key constraints were reported without covering indexes.
- 38 indexes were reported as unused at the time of the advisor snapshot.
- These are INFO findings. Index additions must be prioritised using actual query plans and hot paths; unused indexes must not be dropped without checking workload history and operational use.

### Health

The Supabase health advisor returned no lints in this audit snapshot.

## 5. Provider and AI readiness

The current `commercial_settings.payment_providers` configuration reports:
- M-Pesa: enabled in sandbox; production processing remains disabled.
- Xdigitex: disabled; currency configured as KES with card and mobile gateway types.
- The Founder payments page now distinguishes configuration state from credential readiness.

The Spark AI route was hardened to:
- reject oversized request bodies before processing,
- require the explicit server-side `SPARK_AI_ENABLED=true` feature flag before any model request, (the default is disabled),
- use only server-side `AI_GATEWAY_API_KEY` or `VERCEL_OIDC_TOKEN` credentials (not a client-supplied authentication header),
- treat all client-supplied chat history as untrusted context.

The default model ID `alibaba/qwen3.5-flash` was present in the AI Gateway model catalogue at audit time. No paid AI generation request was made. A live request, cost observation and runtime OIDC verification are still required before enabling Spark AI for learners.

## 6. Release blockers and remaining validation

1. **Vercel:** the previous deployment attempt was rate-limited for 24 hours. Do not force or repeatedly retry deployments; wait for the limit window to clear.
2. **Xdigitex:** keep disabled until KYC, credential configuration, webhook validation, refund/settlement tests and an end-to-end sandbox payment are complete.
3. **Spark AI:** keep disabled or unavailable to learners until the runtime OIDC/API-key path, model response, daily quota and usage reporting are verified in a real Preview deployment.
4. **Database permissions:** review all 39 RLS-protected tables with client grants and trace direct browser-client usage before deciding whether to revoke grants. Do not add policies by default.
5. **Application tests:** add focused tests for assignment publication, lesson unlocking, quiz attempts, submissions, grading, instructor analytics and role/tenant isolation. Current CI coverage is stronger for payments than for learning workflows.
6. **Cross-portal manual QA:** test each role on desktop and mobile, including empty states, error states, slow network, unauthorized access, keyboard navigation and maintenance mode.
7. **Operations:** confirm backups/restore procedure, alerting, logs, rate limits, environment separation and incident response before public launch.
8. **Privacy:** disclose third-party AI processing and learner data sent to the model provider in the Academy privacy notice before enabling Spark AI.

## 7. Release decision

**Status: Not yet production-ready.** Repository-level build and database checks have been used in CI, but the current deployment rate limit and the outstanding live-provider, AI-runtime, database-permission and cross-portal test work prevent a production-readiness sign-off.

No Production deployment, payment activation, broad RLS change or schema migration was performed as part of this audit.

## 8. Founder UX integration

The Founder UX quality changes from the separate Founder navigation pull request were integrated into this Learning Studio release branch after that change merged to `main`. The combined branch retains collapsible Founder navigation, maintenance history, commercial decision and pricing history, maintenance calendar, and Founder operations records. The integration uses the updated `main` versions of the overlapping Founder components so neither feature set is dropped. Re-run the complete repository validation workflow against the combined branch before merging this pull request.
