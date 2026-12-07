# Spark AI 2.0 — Founder Executive workspace

- Added a dedicated Founder Executive Command workspace at /founder/spark-ai, using the existing Founder protected layout and navigation.
- Persistent Founder-owned conversations and streaming chat reuse the shared Spark AI APIs.
- The server supplies verified aggregate counts for active students/instructors, published and pending courses, institution applications, support cases, payment transaction statuses and payout requests.
- No transaction amounts, payment credentials, learner identities or support message bodies are sent to the model.
- Founder AI provides decision support only. It cannot approve, publish, pay, suspend, modify permissions or change platform settings.
- Existing Founder Intelligence dashboards remain intact and continue to provide their operational signals.
- Activation remains gated by SPARK_AI_ENABLED and a configured AI Gateway token.
- The persistent conversation migration remains unapplied to Production; privacy notice, retention policy and cross-portal validation are still required.
