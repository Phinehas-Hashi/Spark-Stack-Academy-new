# Spark AI + Spark Live — Milestone 1 Architecture

Status: first course-tutor runtime slice implemented on this feature branch; disabled by default. The conversation-retention migration is committed to this feature branch but has not been applied to Supabase.
Branch: `feature/spark-ai-live-foundations`
Base commit: `79098899d268916a31ee77745cb3de1c61f46953`

## Decisions

- Spark Live is on hold by the current product decision. Preserve its design notes, but do not implement or activate it while Spark AI is the sole priority.
- Spark AI is designed for enterprise expansion, but the first user-facing capability should be course-grounded tutoring.
- Spark AI is the sole active development priority until its first enterprise-ready release is complete.
- Existing identity remains Firebase Authentication. Existing Academy profiles and application data remain in Supabase PostgreSQL.
- Existing deterministic Founder intelligence remains authoritative for calculations and operational indicators. Generative AI supplements it; it does not replace it.
- No production deployment, provider purchase, paid usage, production key creation, or commercial activation is part of this milestone.

## Current Spark AI implementation status

The initial student tutor slice and first Founder governance controls now exist on this feature branch:
- Student route: `/student/spark-ai`.
- API: `POST /api/ai/chat`.
- Reuses Firebase session verification and active Supabase profile resolution.
- Requires an active/completed enrolment in a published course before retrieving lesson material.
- Retrieves relevant lesson excerpts from that course only and returns clickable source lesson references.
- Streams text from Vercel AI Gateway; the model ID and gateway credential are server-only environment values.
- The feature fails closed unless the deployment gate `SPARK_AI_ENABLED=true`, Founder policy `spark_ai.enabled=true`, `emergencyStop=false`, `studentAccessEnabled=true`, an approved `provider/model` ID and a Gateway credential or Vercel OIDC token are present.
- Spark Live has no runtime changes in this slice.

Conversation history and learner deletion controls are implemented. Conversations expire 30 days after last activity, with a daily protected cleanup job. Founder AI controls, usage metering, atomic request quotas, daily/monthly spend ceilings, live model catalogue selection, and emergency shutdown are implemented in this branch. The migration is tracked but not applied to Supabase. Model quality benchmarking, provider privacy review, instructor tools, and institution tools remain outstanding. No API key creation, paid usage, or production deployment has been performed.

## Repository facts verified

- Next.js 15.5.7, React 19.1, TypeScript 5.9, Node engine >=20.9.
- Supabase JS 2.57.4 and @supabase/ssr 0.6.1 are installed.
- Firebase client/admin packages are installed.
- No AI SDK dependency is installed. The first Spark AI tutor slice calls the Vercel AI Gateway through its server-side OpenAI-compatible streaming API; no browser-side model calls are made.
- The existing server identity helper is `src/lib/auth/require-user.ts`. It validates the Firebase session cookie, resolves the matching Supabase profile by Firebase UID, requires an active account, and can restrict roles.
- The server Supabase client is in `src/lib/supabase/server.ts` and uses the server-only Supabase secret key.
- Existing course data is in `courses`, `course_modules`, and `course_lessons`; course lessons include JSONB `content`.
- Existing enrollment data is in `enrollments`.
- Existing direct messaging uses `conversations`, `conversation_members`, and `messages`. These are not a live classroom transport.
- Existing Founder intelligence is in `src/components/founder/FounderIntelligence.tsx` and the Founder catch-all route.
- Existing calendar pages do not yet provide live classroom session management.
- Supabase project is healthy on PostgreSQL 17.12. The security issue scan returned no warning-or-higher findings at inspection time. This is not a full application security audit.

## Spark AI target architecture

### Request path

1. The Next.js server route authenticates the Firebase session using the existing Academy helper.
2. It resolves the active Academy profile and role. Client-supplied role, profile ID, institution ID, course ID, or entitlement is never trusted without server-side verification.
3. A policy/context layer decides which tools and knowledge sources are available to that profile.
4. The knowledge layer retrieves only published course content or other records the user is authorised to access.
5. The model adapter calls a provider through a server-side gateway. Provider credentials and gateway credentials never reach the browser.
6. Output is streamed to the client. Sources are attached where course material supports the answer.
7. Usage metadata and security-relevant events are recorded with minimised content retention.

### First capability

Course-grounded student tutor:
- Accepts a question plus an explicitly selected course/lesson context.
- Verifies active enrolment or a valid preview entitlement on the server.
- Retrieves only published lesson content from that course.
- Answers with source lesson references.
- Clearly states when the available material does not support an answer.
- Does not grade, publish, change enrolments, issue certificates, approve payments, or execute privileged actions.

### Expansion domains

- Student: tutor, explanations, study plans, practice-question drafts.
- Instructor: lesson and quiz drafting, with instructor approval before publication.
- Institution: aggregate insights scoped to the institution; no cross-tenant access.
- Admin: operational summaries and support drafting, not automatic account or financial actions.
- Founder: executive summaries and analytics, with existing deterministic calculations remaining the source of truth.

### Enterprise controls

- Model routing configured only on the server.
- Per-profile, per-role, and per-institution usage accounting.
- Founder-controlled budgets and disable switch.
- Request size, output size, concurrency, and rate limits.
- Timeouts, provider error handling, and safe fallback messaging.
- Data minimisation, retention controls, deletion workflow, and no model training on Academy content unless explicitly contracted and approved.
- Audit events for tool execution and privileged context access; avoid logging raw prompts or sensitive student data by default.
- Human approval for any action that changes Academy records.

## Spark Live target architecture

### v1 scope

- Instructor creates a scheduled session for a course.
- Server verifies instructor ownership or approved institution authority.
- Enrolled students and explicitly authorised staff can discover/join.
- Backend issues short-lived provider room credentials only after checking session status, role, enrolment, tenant, and maintenance state.
- Provider supplies real-time media transport.
- Spark Stack owns the scheduling, participant policy, classroom UI, attendance ledger, notifications, and audit trail.
- Chat uses a session-scoped channel with verified membership; it is separate from existing direct messages.

### Provider evaluation

Evaluate Daily, LiveKit Cloud, and Agora using a small proof of concept. Compare:
- Browser and mobile-browser support.
- Join latency and reliability from East Africa.
- Audio/video quality under constrained bandwidth.
- SDK maturity for Next.js/React.
- Participant limits and concurrency.
- Metering, free allowance, recording/transcription costs, and currency/payment availability.
- Webhook authenticity, retry semantics, and participant event coverage.
- Data processing terms, storage regions, subprocessors, retention, and deletion.
- Exportability and migration cost.

No provider is selected by this document. Do not embed a provider-specific assumption in the database model until the proof of concept is complete.

### Attendance integrity

- Treat signed provider webhooks as the primary source of participant join/leave events.
- Verify webhook signatures and deduplicate using provider event IDs.
- Client-reported presence may improve UI responsiveness but is not sufficient evidence for official attendance.
- Keep immutable attendance events and derive session summaries from them.
- Recording is out of v1 scope and remains disabled until consent, access, retention, deletion, and legal controls are approved.

## Proposed database entities (design only; not yet migrated)

### AI

- `ai_conversations`: owner profile, optional institution/course scope, title, status, timestamps.
- `ai_messages`: conversation, role, content or safe structured parts, timestamps; retention policy to be decided.
- `ai_usage_events`: profile, institution scope where applicable, model/provider identifiers, token/usage counters, latency, outcome, cost estimate, timestamps. No API keys or raw secrets.
- `ai_knowledge_documents`: source type, course/lesson association, publication state, tenant scope, version/hash.
- `ai_knowledge_chunks`: document reference, chunk text, embedding, metadata and source position. Embedding dimensions and model must be selected before migration.
- `ai_policy_settings`: server-managed feature and budget controls, with Founder-only change workflow.

### Live

- `live_sessions`: course/institution scope, instructor, title, scheduled start/end, status, provider and provider room reference, timestamps.
- `live_session_participants`: session, profile, participant role, invitation/admission state.
- `live_attendance_events`: session, participant, provider event ID, event type, occurred-at, verification metadata; append-only.
- `live_chat_messages`: session, sender, body, sent-at, moderation/deletion metadata.
- `live_provider_webhook_events`: provider event ID, event type, verification status, processing state and timestamps; deduplication key.

### Security requirements for every new table

- RLS enabled on every table in the exposed public schema.
- No broad authenticated policies.
- AI and Live tables are accessed through server routes using verified Firebase identity and server-side Supabase access; do not assume Firebase identity is a Supabase Auth UID.
- Reuse the existing Firebase UID → active Academy profile resolution.
- Tenant and course access checks are performed server-side.
- Revoke default public/anon/authenticated table privileges unless a narrowly scoped client read/write path is deliberately designed and proven safe.
- No service-role key in client bundles.
- Do not use SECURITY DEFINER as a shortcut around RLS. Any privileged RPC requires a documented threat model, narrow execute grants, fixed search_path, and explicit caller verification.

## Initial API boundaries (future implementation)

### AI
- `POST /api/ai/chat`: authenticate, authorise context, stream response.
- `GET /api/ai/conversations`: list only the current user's conversations.
- `GET /api/ai/conversations/[id]`: verify ownership before returning history.
- `DELETE /api/ai/conversations/[id]`: user-initiated deletion subject to retention/audit requirements.
- Founder-only usage and policy endpoints will be separate from student chat routes.

### Live
- `POST /api/live/sessions`: instructor-authorised session creation.
- `GET /api/live/sessions`: role- and tenant-scoped discovery.
- `POST /api/live/sessions/[id]/join`: validate session, enrolment, tenant, maintenance and role; return short-lived provider token.
- `POST /api/live/sessions/[id]/leave`: record client leave signal as supplemental data.
- `POST /api/live/webhooks/[provider]`: verify provider signature, deduplicate, and process provider events.
- Attendance summary routes are read-only and scope-checked.

## Milestone 1 deliverables and exit criteria

1. Architecture and threat boundaries documented.
2. Existing auth, course, enrolment, messaging and Founder intelligence integration points verified.
3. Provider shortlist documented; no vendor selected without a proof of concept and cost review.
4. AI model strategy uses the live AI Gateway model catalogue and current version-matched SDK docs before package/model selection.
5. Database schema reviewed against actual existing tables and constraints before generating migrations.
6. New migration(s) are created through the Supabase CLI migration workflow, reviewed, tested on a development database, and checked with Supabase security/performance advisors before any production application.
7. No production schema changes or provider spend until the relevant test and approval gates are met.

## Explicitly out of scope for this milestone

- Production AI provider keys or paid AI usage.
- Video provider account creation or paid room usage.
- Recording, transcription, breakout rooms, whiteboards, or advanced classroom tools.
- Automatic AI execution of administrative or financial actions.
- Production database migrations or deployment.


## Founder Spark AI Control Centre

- Founder route: `/founder/spark-ai`; the existing Founder Intelligence navigation entry points to this control surface.
- Reuses the audited `founder_configuration` store and configuration history; no separate secret store is introduced.
- Controls: deployment readiness indicators, Founder enable switch, emergency stop, approved Gateway model ID, daily/monthly USD budget ceilings, per-learner daily request quota, per-learner requests/minute, maximum response tokens, and student access.
- Instructor and institution switches remain read-only and disabled because those experiences are not implemented.
- Server route reads Founder policy before each generation. Deployment flag and Founder policy must both permit access.
- `ai_usage_events` stores generation IDs, model/provider, token counts, latency, cost and outcome only. It never stores prompts or response text.
- `reserve_spark_ai_request` uses PostgreSQL advisory transaction locks to atomically enforce per-learner request quotas and global daily/monthly cost ceilings before a Gateway call.
- The Gateway generation lookup is used to reconcile actual cost. Unpriced/interrupted generations block further model calls until reconciled; a protected daily cron at 02:15 UTC attempts reconciliation.
- Usage dashboard shows aggregate spend and operational metadata, not student conversation content.
- The usage table and reservation function are in the existing conversation migration file. That migration remains unapplied; all related runtime features must remain disabled until it is reviewed and applied.
- Founder controls do not activate the feature by themselves: deployment gate, model credential, successful model benchmark, migration, usage ledger and tests are independent release gates.
