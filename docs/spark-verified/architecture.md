# Spark Verified — Foundation Architecture

Status: implementation design baseline  
Product model: free annual Basic Verified + optional recurring Verified Plus subscription  
Review authority: Founder only

## Scope of the first implementation batch

- Establish shared role-specific badge presentation and domain types.
- Define the database and private evidence-storage contract.
- Keep verification separate from Academy account roles and permissions.
- Do not activate subscriptions, create payment products, apply production migrations, or change existing account data in this batch.

## Role mapping

The existing Academy `profiles.role` enum contains:

- `founder`
- `admin`
- `institution_owner`
- `institution_staff`
- `instructor`
- `student`

Spark Verified presents these as five badge identities:

| Academy identity | Spark Verified subject |
| --- | --- |
| founder | Founder profile; internal assignment only |
| admin | Administrator profile; internal assignment only |
| institution_owner / institution_staff | Institution entity; verification belongs to the institution, not each staff member |
| instructor | Instructor profile |
| student | Student profile |

Institution verification must attach to `institutions.id`, not to an individual owner or staff profile. Staff membership does not independently confer an institution badge.

## Proposed relational model

Use dedicated verification records rather than adding verification flags to `profiles` or overloading account roles.

### `verification_applications`

- `id` UUID primary key
- `applicant_profile_id` FK to `profiles.id`
- `subject_type` constrained to `profile` or `institution`
- `subject_profile_id` nullable FK to `profiles.id`
- `subject_institution_id` nullable FK to `institutions.id`
- `subject_role` constrained to institution, instructor or student
- `status` constrained to unverified, pending, verified, rejected, suspended or expired
- `submitted_at`, `updated_at`, `decided_at`
- `applicant_statement` and structured non-sensitive application fields
- A check constraint must require exactly one subject foreign key consistent with `subject_type`.

Applications are submitted by an authenticated account for itself, except institution applications submitted by a currently authorised institution owner.

### `verification_evidence`

- `id` UUID primary key
- `application_id` FK to `verification_applications.id`
- `storage_path` private object key (never a public URL)
- `document_type`, `original_filename`, `mime_type`, `size_bytes`
- `review_status`, `reviewed_at`, `reviewed_by`
- `created_at`

Do not store raw identity document contents, signed URLs or sensitive document data in public profile fields or audit metadata.

### `verification_records`

- `id` UUID primary key
- Exactly one subject: profile or institution
- `role` badge identity
- `status` and `level` (Basic Verified)
- `issued_at`, `expires_at`, `suspended_at`, `revoked_at`
- `approved_by` FK to the Founder profile
- `source_application_id` nullable FK to the approved application
- `internally_assigned` boolean for Founder/Admin assignments only

Basic verification is valid for 12 months. Founder/Admin internal badges are not purchased and do not use the applicant renewal workflow.

### `verification_reviews`

- `id` UUID primary key
- `application_id` FK
- `reviewer_profile_id` FK to `profiles.id`
- `decision`, `reason`, `notes`, `created_at`

Only a profile whose current database role is `founder` may make a verification decision. Enforce this in server-side authorization; do not trust client role fields.

### `verification_entitlements`

- `id` UUID primary key
- Subject profile or institution
- `benefit_code`, `source` (basic or plus)
- `status`, `starts_at`, `ends_at`
- `created_at`, `updated_at`

Entitlements are server-managed. They do not grant Academy roles or permissions.

### Future Verified Plus subscription records

A separate subscription record will track eligible profile/institution subject, plan, billing interval, provider reference, payment state, current period, cancellation and expiry. This table and payment integration are deferred until premium packages, prices, intervals and renewal/refund policy are approved.

## Existing audit system

Reuse `public.audit_logs` for append-only records of application submission, evidence access, review decisions, status changes, internal assignment, renewals and entitlement changes. Avoid creating a duplicate audit subsystem.

## Evidence storage

Proposed private bucket: `spark-verification-evidence`.

- Private bucket only; no public read access.
- No client-side direct downloads.
- Server routes verify the signed Firebase session and the current Founder role before issuing a short-lived signed URL for review.
- Upload paths are generated server-side and scoped to the application.
- Enforce file-size and MIME allowlists; inspect actual file signatures before accepting documents.
- Do not permit HTML, SVG or executable uploads as identity evidence.
- Retention and deletion policy must be approved before enabling uploads.

## Row-level security and server access

- Enable RLS on every new public-schema table.
- Do not add broad `authenticated` read/write policies.
- Browser clients receive no direct access to applications, evidence, reviews, records or entitlements in the initial implementation.
- Existing Next.js server routes authenticate using the Firebase session cookie, resolve the trusted Academy profile, then use the existing server-only Supabase service client after explicit role/ownership checks.
- Never expose Supabase secret/service-role credentials in browser bundles.
- Public badge rendering receives only safe fields: role, current status, Basic expiry and whether Plus is currently active.

## Badge visibility contract

- Pending, rejected, suspended, expired and unverified records never render a verified badge.
- Basic Verified must be current for the full badge to appear.
- Verified Plus is a separate marker and requires both a current Basic Verified record and a current Plus entitlement.
- Cancellation/expiry of Plus removes only Plus benefits; it does not revoke a still-valid Basic Verified record.
- Founder/Admin badges render only when an internal assignment exists.
- No verification state changes Academy role or authorization.

## Migration and release controls

The proposed schema is not yet a production migration. Before migration creation:
1. Review this model against all existing profile, institution, audit and storage policies.
2. Create the migration using the repository's Supabase CLI workflow.
3. Test RLS and constraints against representative Founder, institution owner, instructor and student identities.
4. Run Supabase security/performance advisors.
5. Review the generated migration and storage policies.
6. Obtain explicit approval before applying any production schema or storage changes.

No payment product, subscription price or production data change is included in this foundation batch.
