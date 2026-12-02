# Next.js application foundation

**Status:** Initial application scaffold committed; feature migration is not complete.

## Application shape
- One Next.js App Router application with public routes and five portal namespaces: founder, admin, institution, instructor and student.
- Portal layouts are presentation boundaries only. Every protected server action and route must independently authorize the Firebase identity, database profile, role, resource ownership and institution scope.
- Existing `apps/*` Vite workspaces are retained as historical scaffold material; they are no longer the active application entry point. Do not delete them until migration coverage is reviewed.
- Route preservation is governed by `legacy-page-preservation-inventory.md` and `portal-migration-matrix.md`.

## Identity and data
- Firebase Authentication is the sole identity provider.
- Protected server operations verify Firebase ID tokens with Firebase Admin before loading the Academy profile from Supabase.
- Supabase PostgreSQL stores Academy application data. Firebase UID is the external identity key.
- Service-role credentials are server-only and bypass RLS. Never import them into client components or expose them through public environment variables.
- RLS is enabled with no client policies in the initial migration. This intentionally denies direct client access until role-, ownership- and tenant-scoped policies are reviewed and tested.
- Client-supplied roles, institution IDs, prices, payout amounts and payment states are never authoritative.

## Payments
- Daraja STK Push, C2B validation/confirmation and B2C payouts are distinct server-side workflows.
- Callback handlers must validate provider data, be idempotent, persist provider references safely and reconcile transactions.
- No live credentials or production callback endpoints belong in source control.

## Design
- Shared brand direction: premium gold and white, with page- and portal-specific layouts.
- Do not replace distinct portal experiences with one generic dashboard.
