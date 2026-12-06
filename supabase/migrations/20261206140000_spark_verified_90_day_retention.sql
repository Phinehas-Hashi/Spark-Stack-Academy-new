-- Spark Verified evidence and audit-history retention.
-- Finalized applications retain their decision/status record, but uploaded evidence,
-- review reasons, and Spark Verified audit events are purged 90 days after decision.

alter table public.verification_applications
  add column if not exists retention_completed_at timestamptz;

create index if not exists verification_applications_retention_due_idx
  on public.verification_applications(decided_at)
  where status in ('approved','rejected') and decided_at is not null
    and retention_completed_at is null;

create or replace function public.is_spark_verified_retention_authorized(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(
    p_token is not null
    and p_token = (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'spark_verified_retention_token'
      limit 1
    ),
    false
  );
$function$;

revoke all on function public.is_spark_verified_retention_authorized(text) from public, anon, authenticated;
grant execute on function public.is_spark_verified_retention_authorized(text) to service_role;

-- pg_net is used only to invoke the authenticated cleanup Edge Function.
create extension if not exists pg_net;

-- Keep the invocation credential in Vault; never store it in source control.
do $vault$
begin
  if not exists (select 1 from vault.secrets where name = 'spark_verified_retention_token') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'spark_verified_retention_token',
      'Authorization token for the scheduled Spark Verified 90-day evidence and audit retention job'
    );
  end if;
end;
$vault$;

-- Daily at 02:15 UTC. The function verifies the Vault-held token before using
-- the service role to remove private Storage objects and linked database metadata.
select cron.schedule(
  'spark-verified-retention-daily',
  '15 2 * * *',
  $cron$
    select net.http_post(
      url := 'https://jiqejvhvebuadxojpxpg.supabase.co/functions/v1/spark-verified-retention',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_jvNrg47gtRmdHofTFmglsQ_KSBfSJXm',
        'Authorization', 'Bearer sb_publishable_jvNrg47gtRmdHofTFmglsQ_KSBfSJXm',
        'x-retention-token', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'spark_verified_retention_token'
          limit 1
        )
      ),
      body := jsonb_build_object('requested_at', now()),
      timeout_milliseconds := 10000
    );
  $cron$
);
