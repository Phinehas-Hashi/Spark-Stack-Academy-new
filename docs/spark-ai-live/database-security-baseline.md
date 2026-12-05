# Spark AI + Spark Live — Database Security Baseline

Inspection date: 2026-12-05
Supabase project: `jiqejvhvebuadxojpxpg`
Branch: `feature/spark-ai-live-foundations`
Scope: read-only inspection. No database changes were made.

## Verified existing schema

- Identity table: `public.profiles`; profile primary key is UUID and `firebase_uid` is unique text. Roles include founder, admin, institution_owner, institution_staff, instructor, student. Account status is pending/active/suspended/disabled.
- Course content: `public.courses`, `public.course_modules`, `public.course_lessons`. Courses have instructor and optional institution ownership, publication status, and price. Lessons are JSONB content with course/module references and preview flag.
- Enrolments: `public.enrollments` ties student profile UUID to course UUID and optional institution UUID, with an enum status.
- Institution scope: `public.institution_members` ties institution UUID to profile UUID and member role/status.
- Existing direct messaging: `public.conversations`, `public.conversation_members`, `public.messages`. Do not reuse these as classroom chat without reviewing membership semantics and realtime behavior.
- Supabase PostgreSQL is 17.12.
- pgvector is available in the extension catalogue but is not installed in the database at inspection time. The `pg_extension` query returned no installed vector extension row. Do not create vector columns or select an embedding dimension until a model is chosen and a reviewed migration installs the extension.

## Existing access-control observations

- The queried core tables have RLS enabled.
- The queried core tables returned no rows from `pg_policies`: there are no table policies for the selected tables at inspection time.
- `information_schema.role_table_grants` shows anon and authenticated table privileges on these tables. With RLS enabled and no policies, those roles are denied row access by RLS; however, this arrangement is easy to misconfigure and must not be copied blindly.
- Existing Next.js server Supabase client uses the server-side secret key. That role bypasses RLS. Consequently, every server route using it must independently authenticate the Firebase session, resolve the active Academy profile, and enforce role, course, enrolment and institution scope before reading or writing.
- The existing `requireAcademyUser` helper is the starting point for resolving Firebase session identity to the Supabase profile. Never accept a client-supplied profile UUID, role, course entitlement or institution ID as proof of access.
- The Supabase security advisor reported 60 tables with RLS enabled but no policies (INFO-level lint). This is not equivalent to 60 confirmed exposures; it is a signal to verify intended service-role-only access and direct API grants.
- The performance advisor reported 78 foreign keys without covering indexes (INFO-level). These are existing database-wide findings and are not introduced by Spark AI/Live.

## Required rules for new Spark AI and Live tables

1. Enable RLS on every new public-schema table.
2. Default to no direct anon/authenticated table access. Revoke broad table grants for internal tables unless a specific browser read path is designed with narrowly scoped RLS policies and tested.
3. Prefer server-only access using the existing Firebase-to-profile identity resolution, with explicit server-side authorization on every route.
4. Ensure tenant checks bind both institution membership and course ownership. A course being present in the shared marketplace does not grant access to institution-private metadata.
5. For student tutoring, require active enrolment or a deliberately supported preview entitlement before retrieving non-preview lesson content.
6. AI retrieval must filter by publication status, course ID and authorised user context before data reaches the model. Never rely on prompt instructions as a security boundary.
7. For live rooms, issue a short-lived participant token only after checking session status, course enrolment, instructor ownership, institution membership and maintenance state.
8. Treat provider webhooks as untrusted until their signatures are verified. Deduplicate using provider event IDs and make event processing idempotent.
9. Keep provider credentials, AI gateway credentials and Supabase service-role credentials server-side only.
10. No raw prompts, lesson text, access tokens, provider secrets or unnecessary personal data in application logs.
11. Add database-level unique constraints for provider event IDs and indexes for session/course/profile/time lookups after the schema is reviewed.
12. Test cross-student, cross-course, cross-institution, suspended-account and expired-session denial paths before enabling any feature.

## Existing issues intentionally not changed

- No RLS policy or grant changes were applied to the live database.
- No pgvector extension was enabled.
- No table, index, function, trigger or migration was added.
- The existing 60 RLS/no-policy and 78 unindexed-FK advisor findings were not modified as part of this milestone.
- A separate database-wide access-control review is recommended before broader public launch. Spark AI and Spark Live must not worsen this baseline.

## Read-only checks used

- `information_schema.columns` for the core identity, course, enrolment, institution and messaging tables.
- `pg_policies` for policies on the queried core tables.
- `information_schema.role_table_grants` for anon/authenticated/service_role grants.
- `pg_extension` for pgvector installation state.
- Supabase security and performance advisor scans.
