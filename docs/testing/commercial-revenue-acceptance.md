# Commercial revenue acceptance checklist

Use the sandbox environment first. Never use production M-Pesa credentials for acceptance testing.

## Gate 0 — Build and schema

- [ ] GitHub Actions validates the exact latest `main` commit: dependency install, TypeScript, lint and Next.js build all pass.
- [ ] Supabase migration history includes the matching repository migrations.
- [ ] Founder pricing catalogue loads and writes an append-only history row.
- [ ] No amount is prefilled or assumed. The Founder explicitly chooses each test amount.
- [ ] Revenue streams remain disabled until separately approved by the Founder.

## Gate 5 — Institution onboarding and tenant isolation

1. Register a dedicated institution-owner account and complete Firebase email verification.
2. Submit an institution application with a required registration certificate and optional accreditation evidence. Confirm the combined upload limit is enforced at 4 MB and the Storage bucket remains private.
3. Confirm the owner can see the application reference and status but cannot enter institution operations before approval.
4. As an Academy administrator, move the application from **Pending** to **Under Review**, then request more information. Confirm the owner receives an in-app notification and can resubmit the requested details.
5. Review the resubmission and approve it. Confirm the approval, 14-day trial start, owner membership, audit event and owner notification are committed together. A failed membership or notification write must roll back the approval.
6. Create two test institutions with distinct owners and memberships. Verify that member linking and department reads/writes require the selected `institutionId`, and that a member of Institution A cannot read or mutate Institution B by changing the request ID.
7. Confirm an owner can assign institution administrator access, while an institution administrator cannot assign another administrator or approve Academy verification.
8. Confirm document review links are short-lived signed URLs and application evidence has no public URL.

## Gate 6 — Institution workforce invitations

1. As an approved institution owner, create an invitation for an existing active Academy instructor, staff account, moderator, administrator or student. Confirm the invitation is tied to the selected institution and email.
2. Confirm only the institution owner can invite an institution administrator. Institution admins may invite other permitted roles but cannot grant administrator access.
3. Confirm a second pending invitation to the same email replaces and revokes the previous link, regardless of the selected role.
4. Open the invitation link while signed out. Sign in in a separate tab with the invited account, verify its email, then accept the invitation.
5. Confirm a mismatched email, unverified email, expired token, revoked token, wrong Academy account type and already-active member are rejected.
6. Confirm acceptance is single-use and commits the membership activation, audit event and inviter notification in one database transaction.
7. Confirm a non-member, suspended member, institution student or instructor cannot create, list or revoke workforce invitations.
8. Confirm the invite token is stored only as a SHA-256 hash, is never returned in invitation listings, and expires after seven days.
9. Confirm no email is claimed to have been sent. Until an email provider is integrated, the authorised inviter must share the generated link securely.

## Gate 7 — Institution role permissions

1. Verify the owner can manage all institution areas and is the only role that can grant or revoke institution administrator access.
2. Verify institution administrators can manage members, departments, courses and student operations, but cannot grant administrator privileges or manage Founder-controlled commercial pricing.
3. Verify department managers can manage departments and academic operations but cannot manage finance or institution-wide security.
4. Verify finance managers can access finance and reporting functions but cannot manage academic departments, workforce roles or courses.
5. Verify instructors, moderators and staff receive only their role-specific capabilities; institution students do not receive workforce-management permissions.
6. Attempt each protected API with a role lacking its permission. Confirm the server rejects it even if the client UI is manipulated.
7. Confirm every permission check is evaluated against an active membership in the exact selected institution ID.

## Gate 1 — Paid assessment

1. Founder opens **Commercial Pricing Catalogue**.
2. Founder chooses a sandbox test amount for `assessment_standard` and records a reason.
3. Founder explicitly activates `assessments_examinations` for sandbox testing.
4. Instructor creates a paid standard assessment and publishes it.
5. Student opens the assessment, initiates M-Pesa STK and approves the sandbox prompt.
6. Confirm the payment callback, access grant, assessment attempt and balanced financial ledger entries.
7. Repeat with a failed/cancelled callback and confirm no access grant or revenue posting is created.

## Gate 2 — Certificate issue and verification

1. Complete an eligible course as a student.
2. Founder approves a sandbox amount for `certificate_completion` and confirms the certificate revenue stream is active for sandbox testing.
3. Student pays using M-Pesa sandbox.
4. Confirm exactly one certificate is issued for the completed enrolment.
5. Copy its verification code and open `/verify-certificate` in a signed-out/private browser.
6. Confirm the current code returns an active credential with the correct learner, course and issue date.

## Gate 3 — Certificate replacement

1. Founder approves a separate sandbox amount for `certificate_replacement`.
2. Student submits a replacement request with a reason.
3. Student completes the M-Pesa sandbox payment.
4. Confirm the callback rotates the certificate number and verification code, preserves the previous code in verification history, completes the request and posts balanced ledger entries.
5. Verify the old code returns **replaced** and the new code returns **valid**.

## Gate 4 — Refunds, instructor payouts and institution settlement

- [ ] Use a sandbox course purchase to verify instructor payout accrual.
- [ ] Exercise a full and partial refund; verify the original payment is unchanged, refund journal is balanced and instructor recovery is recorded when applicable.
- [ ] Verify payout reservation prevents concurrent requests from reserving the same earnings.
- [ ] Verify institution subscription invoices use Founder-approved price snapshots.
- [ ] Verify institution-owned course sales settle to the verified institution merchant and do not post Academy course revenue.

## Release controls

- Keep all proposed prices and institution transaction fees subject to Founder approval.
- Keep the proposed 2% institution transaction fee disabled unless the Founder explicitly approves it.
- Do not enable a revenue stream or production payment provider as a side effect of setting a price.
- Sandbox callback tests do not prove live Safaricom settlement. Production requires a separate controlled release and reconciliation review.
