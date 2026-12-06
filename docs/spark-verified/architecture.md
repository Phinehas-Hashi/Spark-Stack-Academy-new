# Spark Verified — Implementation Foundation

Status: completion implementation merged; production migrations applied; feature flag remains disabled pending deployment, role tests and evidence-retention approval  
Product model: free annual Basic Verified + optional recurring Verified Plus subscription  
Review authority: Founder only

## Product rules

- Basic verification is free and valid for 12 months from approval.
- Verified Plus is an optional subscription layered on top of active Basic Verified.
- Subscription payment cannot buy verification approval.
- Founder and Administrator identities are internally assigned, never purchased.
- Verification does not change Academy account roles or permissions.

## Role mapping

| Academy identity | Spark Verified subject |
| --- | --- |
| founder | Founder profile; internal assignment only |
| admin | Administrator profile; internal assignment only |
| institution_owner / institution_staff | Institution entity; verification belongs to the institution |
| instructor | Instructor profile |
| student | Student profile |

Only an active institution owner can submit an institution application. Staff membership does not independently confer the institution badge.

## Database

Applied migration: `20261206043610_spark_verified_foundation.sql`.

- `verification_applications`: application subject, applicant, role, statement and workflow state.
- `verification_evidence`: private object key, document metadata, upload validation and review state.
- `verification_records`: approved Basic Verified status and 12-month validity.
- `verification_reviews`: Founder decision history.
- `verification_entitlements`: server-managed benefit grants, including the `verified_plus` entitlement.
- `verification_plus_plans`: Founder-managed monthly and annual KSh pricing, descriptive benefits and checkout activation.
- `verification_plus_subscriptions`: payment-linked subscription periods for profiles and institutions. Renewals are manual M-Pesa payments; automatic recurring charges are not implemented.

The completion migrations `20261206120000_spark_verified_founder_controls_and_plus.sql` and `20261206123000_spark_verified_plus_mpesa_settlement.sql` have been applied to production. Lookup indexes are applied through `20261206130000_spark_verified_lookup_indexes.sql`. Transactional smoke tests were run separately and rolled back without leaving test records.

Applications progress through draft, pending, needs_information, approved, rejected or withdrawn. Verification records progress through verified, suspended, expired or revoked.

The Founder review RPC checks the active Founder role and applicant eligibility from the database, then applies the decision, verification record and audit event in one transaction. The migration seeds internal, non-expiring badges for existing active Founder and Administrator accounts.

## Server endpoints

- `GET/POST/PATCH /api/verification/applications`: list own applications, create a draft, or update the statement after a request for more information.
- `POST /api/verification/applications/evidence`: upload one private evidence document per request.
- `POST /api/verification/applications/complete`: verify uploaded objects server-side and submit the application for review.
- `GET /api/verification/status`: return safe verification state for the signed-in profile and active institution memberships.
- `GET/POST /api/founder/verification`: Founder-only review queue and decision endpoint.
- `GET/POST /api/founder/verification/records`: Founder-only verification lifecycle controls and reward grants.
- `GET /api/founder/verification/directory?q=...`: search active instructors, students and institutions for founder-issued rewards.
- `GET/PATCH /api/founder/verification/plus-plans`: Founder-managed monthly and annual plan configuration.
- `GET /api/founder/verification/plus-subscriptions`: Founder-only subscriber, billing-period and M-Pesa receipt oversight.
- `GET /api/founder/verification/evidence?evidenceId=...`: Founder-only 60-second signed evidence URL.
- `GET /api/verification/plus-plans`: eligible user plans and current subscription state.
- `POST /api/payments/mpesa/verified-plus` and `GET /api/payments/mpesa/verified-plus/status`: M-Pesa checkout and payer-scoped payment status.

All routes authenticate the Firebase session and resolve the trusted Academy profile through `requireAcademyUser`. The database review function independently checks the active Founder role.

## Evidence storage

Private bucket: `spark-verification-evidence`.

- PDF, JPEG and PNG only; maximum 4 MB per document and three documents per application.
- The server creates server-side uploads through the Next.js API. Each document is uploaded separately and limited to 4 MB to stay below the Vercel function request-body limit; no browser storage key or service-role key is exposed.
- The completion endpoint downloads objects through the server and checks actual file signatures, declared MIME and stored size.
- Storage paths are generated server-side and scoped to the application.
- Founder previews use signed URLs valid for 60 seconds.
- Raw document contents and signed URLs are not stored in application or audit metadata.

The approved evidence and Spark Verified audit retention policy is 90 days after a final Founder decision. The scheduled purge removes private evidence objects, evidence metadata, review-history rows and linked Spark Verified audit events; see `docs/spark-verified/retention.md`.

## Row-level security

RLS is enabled on every new verification table. Direct access is revoked from `public`, `anon` and `authenticated`; only `service_role` receives table grants. The Next.js server uses the existing server-only Supabase client after explicit session, role and ownership checks.

## Deferred

- Badge placement in course cards, public instructor directories and learner-facing institution listings.
- Annual renewal reminders and renewal workflow.
- Founder/Admin internal badge assignment workflow.
- Verified Plus package definitions, prices, subscriptions, payment callbacks and entitlement automation.
- Deploy and verify the scheduled 90-day evidence and audit retention job.
- Automated security and integration tests.

## Release controls

The migration was applied to the production Supabase project on 2026-12-06 after CI passed. Post-application checks confirmed all five tables have RLS enabled, direct access is revoked from anon/authenticated, the evidence bucket is private, and the Founder review RPC is SECURITY INVOKER with execute granted only to service_role. The feature flag remains absent (fail-closed), so applicant workflows are not yet enabled. Complete browser/API role testing and verify the scheduled retention job before activating Spark Verified.

No payment product, subscription price or account-role change is included. The migration added only the verification records for the existing active Founder and Administrator accounts.
