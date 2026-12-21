# Spark Stack Academy — Brevo email setup

## Sender identity

Use the approved sender address:

`notifications@sparkstackinternational.dpdns.org`

In Brevo, add and verify this sender. Then authenticate the domain. Copy the exact SPF and DKIM records Brevo generates into the DigitalPlat DNS zone for `sparkstackinternational.dpdns.org`. Do not guess or reuse DNS values: Brevo generates values for the account/domain. Add the recommended DMARC policy after SPF and DKIM pass.

## Required environment variables

Configure these in Vercel Project Settings → Environment Variables (Production and Preview as appropriate). Never commit secrets.

- `BREVO_API_KEY`: private Brevo API key with transactional email sending access.
- `BREVO_SENDER_EMAIL`: `notifications@sparkstackinternational.dpdns.org`.
- `BREVO_SENDER_NAME`: `Spark Stack Academy`.
- `CRON_SECRET`: long random secret used to protect the retry endpoint. Vercel Cron sends it as a Bearer token.
- `NEXT_PUBLIC_APP_URL`: public Academy URL if later email templates need action links.

## Database and deployment

1. Apply `supabase/migrations/20261221160000_brevo_email_outbox.sql` to the Academy production Supabase project.
2. Add the environment variables above to the Vercel project.
3. Deploy the branch through the normal review and production release process.
4. Confirm the sender/domain are authenticated in Brevo, then test a registration and a low-value payment flow.

## Current delivery behavior

- Firebase remains responsible for authentication and verification emails.
- Academy transactional messages use Brevo and are written to `email_outbox`.
- Registration confirmations, instructor review decisions, institution review decisions and verified Xdigitex payment confirmations are wired.
- Failed delivery is retried with backoff; after six attempts the record is marked failed.
- The outbox retry endpoint is protected by the Vercel cron secret.
- The cron schedule is once daily to remain compatible with Vercel Hobby/free cron limits. Event emails are attempted immediately; the daily job handles queued retries.
- The provider has usage limits. Monitor Brevo usage and the `email_outbox` table; do not treat free delivery as unlimited.

## Manual queue check

The founder/admin database operations should inspect counts by status, not expose message bodies:

```sql
select status, count(*) as messages
from public.email_outbox
group by status
order by status;
```
