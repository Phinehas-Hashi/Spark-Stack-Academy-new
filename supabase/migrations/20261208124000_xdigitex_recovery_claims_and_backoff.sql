-- Phase 4 recovery lifecycle: exclusive worker claims, bounded retries, and dead-letter handling.
alter table public.xdigitex_webhook_inbox
  add column if not exists claim_token uuid,
  add column if not exists claimed_at timestamptz,
  add column if not exists next_retry_at timestamptz not null default now(),
  add column if not exists dead_lettered_at timestamptz;

alter table public.xdigitex_webhook_inbox
  drop constraint if exists xdigitex_webhook_inbox_processing_status_check;
alter table public.xdigitex_webhook_inbox
  add constraint xdigitex_webhook_inbox_processing_status_check
  check (processing_status in (
    'waiting_for_payment','pending_verification','verified','processing',
    'processed','rejected','failed','dead_lettered'
  ));

create index if not exists xdigitex_webhook_inbox_due_recovery_idx
  on public.xdigitex_webhook_inbox(next_retry_at, received_at)
  where processing_status in ('waiting_for_payment','pending_verification','verified','failed','processing');

create or replace function private.claim_xdigitex_recovery_events(p_batch_size integer default 40)
returns table (
  id uuid,
  event_key text,
  provider_reference text,
  event_type text,
  attempts integer,
  claim_token uuid
)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  update public.xdigitex_webhook_inbox
  set processing_status='dead_lettered',
      dead_lettered_at=coalesce(dead_lettered_at,now()),
      claim_token=null,
      last_error=coalesce(last_error,'Maximum automatic recovery attempts reached.')
  where processing_status='processing'
    and attempts >= 8
    and claimed_at < now() - interval '10 minutes';

  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 40 then
    raise exception 'Recovery batch size must be between 1 and 40';
  end if;

  return query
  with candidates as (
    select inbox.id
    from public.xdigitex_webhook_inbox as inbox
    where inbox.processing_status in ('waiting_for_payment','pending_verification','verified','failed','processing')
      and inbox.next_retry_at <= now()
      and inbox.attempts < 8
      and (inbox.claimed_at is null or inbox.claimed_at < now() - interval '10 minutes')
    order by inbox.next_retry_at asc, inbox.received_at asc
    for update skip locked
    limit p_batch_size
  ), claimed as (
    update public.xdigitex_webhook_inbox as inbox
    set processing_status='processing',
        attempts=inbox.attempts+1,
        claim_token=gen_random_uuid(),
        claimed_at=now(),
        last_error=null
    from candidates
    where inbox.id=candidates.id
    returning inbox.id,inbox.event_key,inbox.provider_reference,inbox.event_type,
      inbox.attempts,inbox.claim_token
  )
  select claimed.id,claimed.event_key,claimed.provider_reference,claimed.event_type,
    claimed.attempts,claimed.claim_token
  from claimed;
end;
$$;

revoke all on function private.claim_xdigitex_recovery_events(integer) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.claim_xdigitex_recovery_events(integer) to service_role;

create or replace function public.claim_xdigitex_recovery_events(p_batch_size integer default 40)
returns table (
  id uuid,
  event_key text,
  provider_reference text,
  event_type text,
  attempts integer,
  claim_token uuid
)
language sql
security invoker
set search_path = pg_catalog, private
as $$
  select * from private.claim_xdigitex_recovery_events(p_batch_size);
$$;

revoke all on function public.claim_xdigitex_recovery_events(integer) from public,anon,authenticated;
grant execute on function public.claim_xdigitex_recovery_events(integer) to service_role;

-- Old claims can be recovered after a worker crash; exhausted events are quarantined.
update public.xdigitex_webhook_inbox
set processing_status='dead_lettered',
    dead_lettered_at=coalesce(dead_lettered_at,now()),
    last_error=coalesce(last_error,'Maximum automatic recovery attempts reached.')
where processing_status in ('waiting_for_payment','pending_verification','verified','failed')
  and attempts >= 8;
