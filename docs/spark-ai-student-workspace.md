# Spark AI — Student workspace

The student portal exposes the shared Spark AI conversation service at `/student/spark-ai`.

## Experience
- Student-only navigation entry under Workspace.
- Persistent conversation list with create, select, and delete actions.
- Conversation history is loaded from the owner-scoped API.
- Chat responses stream from the shared server endpoint.
- The composer remains disabled until both `SPARK_AI_ENABLED=true` and an AI Gateway credential are present.
- The existing lesson companion remains available in the course player; this workspace provides a general student study assistant.

## Safety
- Student identity and portal are derived server-side.
- Conversation APIs scope records to the authenticated profile and student portal.
- The shared assistant prompt prohibits completing graded work or revealing assessment answer keys.
- Do not enable AI until the privacy notice explains third-party model processing and retention expectations have been reviewed.

## Routes
- Page: `/student/spark-ai`
- Conversation list/create: `/api/spark-ai/conversations`
- Conversation history/delete: `/api/spark-ai/conversations/[conversationId]`
- Streaming chat: `/api/spark-ai/chat`
