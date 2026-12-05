# Spark AI + Spark Live — Proposed Database Schema Plan

Status: first Spark AI conversation schema migration is committed to the feature branch but has NOT been applied to Supabase. Remaining proposed AI and all Spark Live tables are design-only.
Inspection date: 2026-12-05
Branch: `feature/spark-ai-live-foundations`

## Existing entities to reuse

| Existing table | Verified role in the new design |
|---|---|
| `profiles` | Academy identity and role; `id` is the UUID used by application tables; `firebase_uid` links to Firebase Authentication |
| `courses` | Course owner, optional institution scope and publication status |
| `course_modules` | Module hierarchy |
| `course_lessons` | JSONB lesson content and preview flag |
| `enrollments` | Student course entitlement; only `active` or `completed` should normally grant full course tutoring |
| `institution_members` | Institution membership and member role/status |
| `notifications` | Existing notification delivery model; reuse for class reminders after session scheduling is built |
| `audit_logs` | Existing audit foundation; verify its schema and append-only behavior before relying on it for new security events |

The existing `messages` and `conversations` tables are direct messaging. Keep Spark Live chat separate and scoped to one live session.

## Implemented first-release AI conversation tables (migration committed, not applied)

The approved retention decision is 30 days after the last conversation activity. Learners may delete a conversation immediately. Expiry is refreshed after each completed tutor response. A daily Vercel Cron job deletes expired conversation rows; message rows cascade-delete with their parent conversation.

### `ai_conversations`

- `id uuid primary key`
- `user_id uuid not null references profiles(id) on delete cascade`
- `course_id uuid null references courses(id) on delete set null`
- `title text not null` (1–120 characters)
- `created_at`, `updated_at`, `expires_at timestamptz not null`
- Indexes: `(user_id, updated_at desc)` and `(expires_at)`.

### `ai_messages`

- `id uuid primary key`
- `conversation_id uuid not null references ai_conversations(id) on delete cascade`
- `role text not null` constrained to `user` or `assistant`
- `content text not null` (1–12,000 characters)
- `sources jsonb not null` constrained to an array
- `created_at timestamptz not null`
- Index: `(conversation_id, created_at)`.

Both tables have RLS enabled and no direct `anon` or `authenticated` grants. Only the server-side `service_role` can access them; application APIs independently enforce the Firebase-backed Academy session and `user_id` ownership. The migration is `supabase/migrations/20261205010000_spark_ai_conversation_retention.sql`.

### Retention execution

- `/api/cron/ai-retention` requires a constant-time checked Bearer token from `CRON_SECRET`.
- `vercel.json` schedules it daily at 02:00 UTC.
- The cron route deletes only conversations whose `expires_at` has passed; the foreign key cascades their messages.
- If `CRON_SECRET` is not configured, cleanup fails closed with HTTP 503.

## Remaining proposed AI tables

### `ai_usage_events`

- `id uuid primary key`
- `profile_id uuid null references profiles(id)`
- `institution_id uuid null references institutions(id)`
- `feature_key text not null`
- `provider text not null`
- `model_id text not null`
- `input_tokens bigint not null default 0`
- `output_tokens bigint not null default 0`
- `estimated_cost_usd numeric(18,8) null`
- `latency_ms integer null`
- `outcome text not null`
- `created_at timestamptz not null`

Do not include raw prompts, lesson content, provider tokens or user secrets. Add indexes for profile/time and institution/time aggregation.

### `ai_knowledge_documents`

- `id uuid primary key`
- `course_id uuid not null references courses(id)`
- `lesson_id uuid not null references course_lessons(id)`
- `source_checksum text not null`
- `source_version text not null`
- `publication_state text not null`
- `embedding_model_id text null`
- `chunking_version text not null`
- `indexed_at timestamptz null`
- `created_at timestamptz not null`

A content change or publication withdrawal must invalidate or re-index derived knowledge.

### `ai_knowledge_chunks`

- `id uuid primary key`
- `document_id uuid not null references ai_knowledge_documents(id)`
- `chunk_index integer not null`
- `content text not null`
- `token_count integer null`
- `embedding vector(<dimension>)` — dimension intentionally unresolved until an embedding model is selected.
- `source_position jsonb null`
- Unique `(document_id, chunk_index)`.

Before creating this table:
1. Choose an embedding model based on course language coverage, retrieval quality and cost.
2. Confirm its output dimension and normalization behavior.
3. Enable pgvector through a reviewed Supabase migration. The extension is available but was not installed at inspection time.
4. Choose HNSW/IVFFlat only after realistic data-volume and query-plan tests.
5. Define re-embedding and model-version migration strategy.

### AI policy and budgets

Do not create a second unreviewed Founder configuration system. Inspect the existing `founder_configuration` schema and approval workflow. Reuse it only if it supports typed settings, audit history, explicit Founder approval and safe runtime reads. Otherwise propose a narrow `ai_policy_settings` table with service-role-only writes and Founder-only audited API changes.

Required controls: global enabled flag, role feature flags, per-user daily budget, institution monthly budget, max input/output tokens, concurrency/rate limits, allowed model IDs, fallback policy and emergency kill switch.

## Proposed Spark Live tables

### `live_sessions`

- `id uuid primary key`
- `course_id uuid not null references courses(id)`
- `institution_id uuid null references institutions(id)`
- `instructor_profile_id uuid not null references profiles(id)`
- `title text not null`
- `description text null`
- `provider_key text not null` — adapter key, not a credential.
- `provider_room_id text null` — unique within provider.
- `status text not null` — scheduled, live, completed, cancelled.
- `scheduled_start_at timestamptz not null`
- `scheduled_end_at timestamptz not null`
- `started_at timestamptz null`
- `ended_at timestamptz null`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

Course and institution scope must be validated against current course ownership and instructor authority at creation and again at join. Store institution scope as a consistency snapshot, not as proof of membership.

### `live_session_participants`

- `id uuid primary key`
- `session_id uuid not null references live_sessions(id)`
- `profile_id uuid not null references profiles(id)`
- `participant_role text not null` — instructor, student, moderator.
- `admission_status text not null` — invited, admitted, blocked, removed.
- `created_at timestamptz not null`
- Unique `(session_id, profile_id)`.

A participant row is not by itself a current entitlement. Re-check enrolment, membership, account status and maintenance restrictions when issuing a join token.

### `live_attendance_events`

- `id uuid primary key`
- `session_id uuid not null references live_sessions(id)`
- `profile_id uuid not null references profiles(id)`
- `provider_event_id text not null unique`
- `event_type text not null` — joined, left, disconnected, reconnected.
- `occurred_at timestamptz not null`
- `received_at timestamptz not null`
- `verification_method text not null`
- `payload_hash text null`

Append-only. Derive attendance summaries from verified provider events; do not treat a browser's own leave report as authoritative.

### `live_chat_messages`

- `id uuid primary key`
- `session_id uuid not null references live_sessions(id)`
- `sender_profile_id uuid not null references profiles(id)`
- `body text not null`
- `sent_at timestamptz not null`
- `deleted_at timestamptz null`
- `moderation_state text not null`

Every read and write must verify the sender is an admitted session participant. Chat messages must never be readable by all course enrollees if the session is restricted to a subset.

### `live_provider_webhook_events`

- `id uuid primary key`
- `provider_key text not null`
- `provider_event_id text not null`
- `event_type text not null`
- `received_at timestamptz not null`
- `processed_at timestamptz null`
- `processing_status text not null`
- `payload_hash text not null`
- Unique `(provider_key, provider_event_id)`.

Do not persist raw webhook bodies unless a documented incident/debug requirement and retention policy justify it. Verify signatures against the raw request body before parsing/processing.

## Indexes and constraints to include in reviewed migration

- AI conversations: `(owner_profile_id, updated_at desc)`.
- AI messages: unique `(conversation_id, sequence_no)`.
- AI usage: `(profile_id, created_at desc)`, `(institution_id, created_at desc)`.
- AI documents: unique source/version identity for lesson + checksum + chunking version.
- AI chunks: unique `(document_id, chunk_index)`; vector index chosen only after dimension and data volume are known.
- Live sessions: `(course_id, scheduled_start_at)`, `(institution_id, scheduled_start_at)`, `(instructor_profile_id, scheduled_start_at)`.
- Live participants: unique `(session_id, profile_id)`.
- Attendance: unique provider event ID; `(session_id, profile_id, occurred_at)`.
- Chat: `(session_id, sent_at)`.
- Webhook events: unique `(provider_key, provider_event_id)`.

## Decisions intentionally open

- AI conversation retention period and deletion semantics.
- Whether user conversation content is retained at all in the first AI pilot.
- Selected embedding model, dimensions, and multilingual retrieval benchmark.
- Whether course source chunks need tenant-specific copies or can safely be shared for marketplace courses.
- Video provider and exact participant token TTL.
- Maximum participants per class and concurrency limits.
- Whether institutional live classes may include non-enrolled invitees.
- Approved data processing regions and subprocessors.
- Whether live chat retention follows existing message policy or a separate shorter policy.

The first conversation SQL migration is tracked in the feature branch but has not been applied to the Supabase project. No Spark Live SQL has been generated or applied.


## Founder AI governance and usage metering (migration committed, not applied)

### `ai_usage_events`

- `id uuid primary key`
- `profile_id uuid null references profiles(id) on delete set null`
- `generation_id text unique null`
- `model_id text not null`, `provider_name text null`
- `input_tokens bigint not null default 0`, `output_tokens bigint not null default 0`
- `estimated_cost_usd numeric(18,10) null`
- `outcome text`: started, completed, completed_unpriced, failed, interrupted
- `latency_ms integer null`, `created_at timestamptz not null`
- Indexes support profile/time and global time/cost reporting.
- RLS enabled; direct public/anon/authenticated privileges revoked; service_role only.
- No prompts, response text, lesson content or secrets are stored.

### Atomic reservation function

`public.reserve_spark_ai_request(...)` is SECURITY INVOKER, uses an empty search_path, verifies the service_role JWT claim, obtains a global budget advisory lock and a learner quota lock, checks per-minute/daily request limits and daily/monthly USD ceilings, and inserts a `started` usage event. Execute is revoked from public/anon/authenticated and granted to service_role only. The app must fail closed when this RPC or its ledger is unavailable.

Founder policy is stored as the `spark_ai` section in the existing `founder_configuration` table. Defaults are disabled, emergency stop engaged, student access disabled, and conservative request/spend ceilings. Configuration changes use the existing audited Founder settings RPC/history.
