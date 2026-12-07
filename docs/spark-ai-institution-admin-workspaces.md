# Spark AI 2.0 — Institution and Admin workspaces

## Institution workspace
- Added Spark AI to the existing institution workspace navigation and view.
- Conversation creation stores the selected institution ID as server-validated context.
- The chat endpoint rechecks active membership or institution ownership on every request.
- Live aggregate counts are fetched only for categories granted by the user's institution role: members, courses, enrolments and invoices.
- No member identities, learner records, invoice amounts, raw announcements or private financial details are included.
- If the institution membership or context query fails, the request fails closed.

## Admin workspace
- Added a dedicated /admin/spark-ai page and sidebar entry.
- Uses the existing admin-only layout guard.
- The chat endpoint supplies aggregate operational counts for active students, instructors, courses awaiting review, open support tickets, submissions awaiting review and payment transaction statuses.
- No payment amounts, credentials, support message bodies, learner identities or private audit details are provided.

## Safeguards
- Both workspaces use owner-scoped persistent conversations and server-derived portal roles.
- AI remains disabled unless SPARK_AI_ENABLED=true and a Gateway credential exists.
- No AI action can publish content, change permissions, approve courses, alter payments or suspend accounts.
- The persistent conversation migration remains unapplied to the shared Production database.
