# Rebuild implementation status

**Branch:** `rebuild/nextjs-supabase-foundation`  
**Reference:** `docs/legacy-page-preservation-inventory.md`

This file separates committed scaffolding from completed product workflows. A route shell is not counted as a migrated page.

## Foundation

| Workstream | Status | Notes |
|---|---|---|
| Next.js App Router | Scaffolded | Single application; legacy Vite workspaces retained as reference |
| Gold + white design foundation | Started | Shared tokens and public landing-page styling; individual page design still required |
| Firebase client configuration | Scaffolded | Uses environment variables |
| Firebase Admin verification | Implemented in foundation | ID-token verification and server session-cookie utilities |
| Session exchange | Implemented in foundation | CSRF double-submit check; HttpOnly session cookie |
| Role-based portal guards | Implemented in foundation | Founder, admin, instructor, student and institution role checks |
| Supabase server client | Scaffolded | Service-role key remains server-only |
| PostgreSQL core schema | Migration drafted | Profiles, institutions, courses, modules, lessons, enrolments, pricing, payments, ledger, audit |
| PostgreSQL feature schema | Migration drafted | Progress, assignments, quizzes, certificates, messaging, announcements, notifications, payouts, rewards, support |
| RLS policies | Not implemented | RLS is enabled and denies client access until explicit policies are reviewed |
| Daraja integration | Not implemented | No live or sandbox payment calls are enabled |
| Vercel deployment | Not configured | GitHub Pages deployment disabled to match approved hosting stack |
| Automated build verification | Pending | CI workflow added; a successful build has not yet been confirmed |

## Route shells

The following route shells exist, but are not accepted feature migrations:
- Public landing page, course catalogue placeholder, login, signup placeholder, privacy/terms/report links.
- Separate private staff login.
- Founder, admin, instructor, student and institution portal entry pages.
- Public institution registration placeholder.

## Not yet migrated

- Full route-by-route implementation for all 127 inventoried HTML files.
- Page-specific portal navigation, dashboards, tables, drawers, forms and responsive interactions.
- Course creation/review/publishing, learner enrolment, course player and progress updates.
- Assignment authoring/submission/grading, quizzes and certificates.
- Institution applications, approval, tenant membership and role administration.
- Founder-controlled pricing and premium plans.
- M-Pesa STK Push, C2B verification, B2C payouts and reconciliation.
- Messaging, announcements, notifications, support and reports.
- AI, offline learning and other legacy capabilities identified in the source audit.

## Acceptance gates

1. Install dependencies and pass lint, typecheck and production build.
2. Apply migrations to a non-production Supabase project and verify schema constraints.
3. Write and test RLS policies and server authorization for every role and tenant boundary.
4. Complete Firebase signup, email verification, sign-in, session refresh and sign-out.
5. Migrate every inventoried route with tests and page-level visual review.
6. Test complete course, enrolment, assessment, certificate and payment lifecycles.
7. Verify mobile/desktop behavior and run staging acceptance before production deployment.
