# Spark AI 2.0 — Foundation

## Scope

This phase establishes shared, role-aware AI services and persistent conversation history. It does not enable AI Gateway requests or change production feature flags.

## Portal mapping

- `student` → Student
- `instructor` → Instructor
- `institution_owner` and `institution_staff` → Institution
- `admin` → Admin
- `founder` → Founder

The server derives the portal from the authenticated Firebase-backed Academy profile. Client-supplied portal values are never used to grant access.

## Conversation storage

- `spark_ai_conversations` stores owner, portal, title, allow-listed context, status and activity timestamps.
- `spark_ai_messages` stores user/assistant messages and the model used.
- Both tables have RLS enabled.
- Direct access is revoked from `PUBLIC`, `anon` and `authenticated`; only the server-side `service_role` client is granted table access.
- Every API query additionally scopes rows to the authenticated profile and server-derived portal.
- Conversation deletion cascades to its messages.

## Chat

- `POST /api/spark-ai/chat` validates conversation ownership and portal.
- Existing `consume_spark_ai_daily_quota` RPC is reused.
- Gateway streaming is proxied as server-sent events.
- Conversation history is loaded from the database, never trusted from a browser-provided history array.
- A fast model is selected by default. A separately configured reasoning model is selected for complex prompts; if none is configured, the fast model is used.
- AI remains disabled unless `SPARK_AI_ENABLED=true` and an AI Gateway credential is configured.

## Required before enabling

1. Apply the migration and verify table RLS, grants and indexes.
2. Configure a low-cost Gateway credential and explicit fast model. Configure a reasoning model only after cost review.
3. Update the privacy notice to disclose third-party AI processing, data sent to model providers, retention and deletion.
4. Add retention/cleanup policy and user-facing history controls.
5. Run role-isolation, conversation-ownership, quota, streaming, interruption and provider-failure tests.
6. Complete portal-specific context retrieval before describing metrics or records as live intelligence.

## Not included in this phase

- Portal UI integration and dedicated workspaces.
- Course/instructor/institution/admin/founder data tools.
- Autonomous actions or action approval UI.
- Any payment or platform-setting mutation.


## Validation note

This commit is included in the repository's standard pull-request validation run; it does not change runtime behavior.


Validation checkpoint: the shared AI route, conversation ownership checks and maintenance gate are included in the current foundation commit.


## Instructor workspace

- Dedicated `/instructor/spark-ai` page and Instructor sidebar entry.
- Uses the shared server-derived instructor portal identity and owner-scoped persistent conversation APIs.
- Supports conversation history, creation, deletion and streamed chat responses.
- Starter prompts focus on lesson planning, teaching schedules, formative assessments and assignment rubrics.
- Instructor remains responsible for grading, publishing and course changes.
- This workspace does not yet retrieve instructor course or learner records; it must not be presented as live course analytics.
- Activation remains subject to the shared feature flag, Gateway credential, privacy notice, migration and validation gates.
