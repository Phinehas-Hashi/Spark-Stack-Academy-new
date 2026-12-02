# Next.js application foundation

**Status:** Initial application scaffold committed; feature migration is not complete.

- One Next.js App Router application with public routes and five portal namespaces: founder, admin, institution, instructor and student.
- Portal layouts are presentation boundaries only. Every protected server operation must authorize Firebase identity, database profile, role, resource ownership and institution scope.
- Existing `apps/*` Vite workspaces remain historical reference material; they are not the active application entry point and must not be deleted until migration coverage is reviewed.
- Firebase Authentication is the sole identity provider. Supabase PostgreSQL stores Academy application data. Firebase UID is the external identity key.
- Protected server operations verify Firebase ID tokens with Firebase Admin before loading the Academy profile.
- Supabase service-role credentials are server-only and bypass RLS. Never import them into client components or expose them through public environment variables.
- RLS is enabled with no client policies in migration 0001. This intentionally denies direct client access until policies are reviewed and tested.
- Client-supplied roles, institution IDs, prices, payout amounts and payment states are never authoritative.
- Daraja STK Push, C2B validation/confirmation and B2C payouts are separate server-side workflows with idempotent callbacks and reconciliation.
- Shared brand direction is premium gold and white. Pages retain distinct layouts and styles; do not replace portals with generic dashboards.
