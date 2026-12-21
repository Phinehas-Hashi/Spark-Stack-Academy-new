-- Transactional email delivery queue for Spark Stack Academy.
-- All access is server-side through the Supabase service role.
create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  recipient_email text not null,
  recipient_profile_id uuid references public.profiles(id) on delete set null,
  firebase_uid text,
  category text not null default 'transactional'
    check (category in ('transactional','course_updates','assignment_updates','payment_updates','announcements')),
  subject text not null check (char_length(subject) between 1 and 180),
  html_body text not null,
  text_body text not null,
  dedupe_key text unique,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.email_outbox enable row level security;
revoke all on table public.email_outbox from anon, authenticated;
grant all on table public.email_outbox to service_role;
create index if not exists email_outbox_pending_idx
  on public.email_outbox(next_attempt_at, created_at)
  where status = 'pending';

create or replace function public.claim_email_outbox_batch(p_limit integer default 25)
returns table (
  id uuid,
  recipient_email text,
  subject text,
  html_body text,
  text_body text,
  attempts integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidates as (
    select e.id
    from public.email_outbox e
    where ((e.status = 'pending' and e.next_attempt_at <= now())
        or (e.status = 'processing' and e.updated_at < now() - interval '15 minutes'))
      and e.attempts < 6
    order by e.created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 25), 50))
  ), claimed as (
    update public.email_outbox e
      set status = 'processing', updated_at = now()
    from candidates c
    where e.id = c.id
    returning e.id, e.recipient_email, e.subject, e.html_body, e.text_body, e.attempts
  )
  select claimed.id, claimed.recipient_email, claimed.subject,
         claimed.html_body, claimed.text_body, claimed.attempts
  from claimed;
end;
$$;

revoke all on function public.claim_email_outbox_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_email_outbox_batch(integer) to service_role;
