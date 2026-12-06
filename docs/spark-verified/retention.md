# Spark Verified — Evidence and Audit Retention

- Retention period: 90 days after a final Founder decision.
- Final decisions covered: approved and rejected applications with a non-null `decided_at`.
- Daily purge schedule: 02:15 UTC through Supabase Cron and a protected Edge Function.
- Deleted after the retention period:
  - Original private evidence objects in `spark-verification-evidence`.
  - Corresponding `verification_evidence` metadata rows.
  - `verification_reviews` decision/review reason history for the application.
  - `audit_logs` events with `spark_verification_*` actions tied to that application or its evidence.
- Founder-issued verification lifecycle audit events (`spark_verification_founder_*`) are deleted 90 days after their own event timestamp.
- Preserved:
  - The application row, final status, decision timestamp and retention completion timestamp.
  - The current `verification_records` badge status, issue/expiry dates and subject association.
  - Verified Plus subscriptions, payment transactions, M-Pesa receipts and financial records.
  - All audit events unrelated to Spark Verified.
- The cleanup function is idempotent, processes at most 100 applications per run, deletes Storage objects before their metadata, and marks each application complete only after its linked cleanup succeeds.
- The Edge Function has JWT gateway verification disabled only because the scheduled call uses a separate high-entropy token stored in Supabase Vault. The function validates that token through a service-role-only database RPC before doing any work. The token is never committed to the repository.
