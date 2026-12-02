# Spark Stack Academy — Clean Rebuild

A premium learning platform by **Spark Stack International Tech Firm**.

## Locked technology stack

This stack is the approved baseline for the rebuild. Do not substitute technologies without an explicit decision from the project owner.

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | Next.js + React + Tailwind CSS | Public website, marketplace, checkout and five portals |
| Authentication | Firebase Authentication | Google and email identity; role-aware sessions |
| Database | Supabase PostgreSQL | Academy application data |
| Backend | Next.js API Routes | Trusted business logic and integrations |
| Serverless | Supabase Edge Functions | Background and event-driven operations |
| Payments | Safaricom Daraja API | M-Pesa STK Push, C2B verification and approved payout flows |
| Hosting | Vercel + Supabase + Firebase | Application hosting and managed services |
| Source control | GitHub | Source history and collaboration |

### Identity and database boundary

Firebase Authentication is the identity provider. Supabase PostgreSQL is the application database. The backend must verify Firebase ID tokens using the Firebase Admin SDK before authorizing protected operations. Database access must be protected by explicit authorization checks and appropriately designed Row Level Security; never trust a client-supplied role or UID.

Daraja credentials and payment callback verification must remain server-side. STK Push, C2B confirmation/validation and B2C payouts are distinct flows; B2C requires the relevant Safaricom product access and configuration.

## Product preservation commitment

This is a clean technical rebuild, not a product or feature reduction.

- Preserve all five portals: Founder, Admin, Institution, Instructor and Student.
- Preserve the public website, authentication pages, marketplace, course learning experience, payments and supporting pages.
- Preserve approved branding, page purposes, navigation, business rules and user-facing capabilities.
- Rebuild implementation in Next.js; do not carry forward legacy Firebase/Firestore implementation code by default.
- Every legacy HTML page must be mapped to a Next.js route or an explicitly documented replacement. No page may be silently dropped.
- The audited source-page inventory is [docs/legacy-page-preservation-inventory.md](docs/legacy-page-preservation-inventory.md).

## Portal and route principles

- Keep private Founder and Admin entry points separate from ordinary student/instructor entry points.
- Enforce role and resource permissions on the server, not only in the UI.
- Keep page composition and visual styling intentional and page-specific while sharing the approved design tokens and components.
- Maintain responsive desktop and mobile experiences.

## Delivery sequence

1. Legacy route, feature, design and business-rule audit.
2. Next.js application foundation and environment configuration.
3. Firebase Auth integration and server-side token verification.
4. Supabase schema, migrations, RLS policies and typed data access.
5. Shared design system and public pages.
6. Portal shells and page-by-page implementation.
7. Course, enrollment, institutional and instructor workflows.
8. Daraja payment integration and financial reconciliation.
9. Security, accessibility, integration and end-to-end testing.
10. Staging acceptance and controlled production deployment.

## Development status

This branch is the clean-rebuild foundation. Existing scaffold files are being replaced or reconciled with the locked stack. A documented page inventory is not evidence that all routes or features have already been implemented.

## Environment variables

Use `.env.local` for local secrets and configure production secrets in Vercel/Supabase/Firebase as applicable. Never commit credentials. Keep `.env.example` limited to variable names and safe placeholders.
