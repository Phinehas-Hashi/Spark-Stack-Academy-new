-- Spark AI conversations are private application data.
-- Conversation expiry is a sliding 30-day window from the last interaction.
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text not null default 'New conversation' check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) between 1 and 12000),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  created_at timestamptz not null default now()
);

create index if not exists ai_conversations_user_updated_idx
  on public.ai_conversations(user_id, updated_at desc);
create index if not exists ai_conversations_expiry_idx
  on public.ai_conversations(expires_at);
create index if not exists ai_messages_conversation_created_idx
  on public.ai_messages(conversation_id, created_at);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

-- All access is mediated by authenticated Academy server routes using the
-- server-only Supabase secret key. Never grant browser roles direct access.
revoke all on table public.ai_conversations from public, anon, authenticated;
revoke all on table public.ai_messages from public, anon, authenticated;
grant select, insert, update, delete on table public.ai_conversations to service_role;
grant select, insert, update, delete on table public.ai_messages to service_role;

comment on table public.ai_conversations is
  'Private Spark AI conversation metadata. Expired 30 days after last activity.';
comment on table public.ai_messages is
  'Private Spark AI conversation messages. Cascade-deleted with their conversation.';

-- Founder-visible operational metering. Prompts and message bodies are never stored here.
create table if not exists public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  generation_id text unique,
  model_id text not null,
  provider_name text,
  input_tokens bigint not null default 0 check (input_tokens >= 0),
  output_tokens bigint not null default 0 check (output_tokens >= 0),
  estimated_cost_usd numeric(18,10),
  outcome text not null check (outcome in ('started','completed','completed_unpriced','failed','interrupted')),
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_profile_created_idx
  on public.ai_usage_events(profile_id, created_at desc);
create index if not exists ai_usage_created_idx
  on public.ai_usage_events(created_at desc);
create index if not exists ai_usage_cost_created_idx
  on public.ai_usage_events(created_at desc) include (estimated_cost_usd, outcome);

alter table public.ai_usage_events enable row level security;
revoke all on table public.ai_usage_events from public, anon, authenticated;
grant select, insert, update on table public.ai_usage_events to service_role;

comment on table public.ai_usage_events is
  'Spark AI operational usage and cost ledger. Contains no prompts, message bodies or secrets.';

-- Atomically reserve a learner request under the global spend lock and per-learner quota lock.
create or replace function public.reserve_spark_ai_request(
  p_profile_id uuid,
  p_model_id text,
  p_minute_limit integer,
  p_daily_request_limit integer,
  p_daily_budget_usd numeric,
  p_monthly_budget_usd numeric
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_day_start timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v_month_start timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  v_minute_count integer;
  v_daily_count integer;
  v_daily_spend numeric;
  v_monthly_spend numeric;
  v_unpriced boolean;
  v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service_role_required';
  end if;
  if p_profile_id is null or p_model_id is null or length(p_model_id) > 160
     or p_minute_limit < 1 or p_daily_request_limit < 1
     or p_daily_budget_usd <= 0 or p_monthly_budget_usd <= 0 then
    raise exception 'invalid_spark_ai_reservation';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('spark-ai-global-budget', 0));
  perform pg_advisory_xact_lock(hashtextextended('spark-ai-learner:' || p_profile_id::text, 0));

  select count(*)::integer into v_minute_count
  from public.ai_usage_events
  where profile_id = p_profile_id and created_at >= v_now - interval '1 minute'
    and outcome in ('started','completed','completed_unpriced','interrupted');

  if v_minute_count >= p_minute_limit then
    return jsonb_build_object('status', 'minute_limit');
  end if;

  select count(*)::integer into v_daily_count
  from public.ai_usage_events
  where profile_id = p_profile_id and created_at >= v_day_start
    and outcome in ('started','completed','completed_unpriced','interrupted');

  if v_daily_count >= p_daily_request_limit then
    return jsonb_build_object('status', 'daily_limit');
  end if;

  select
    coalesce(sum(estimated_cost_usd) filter (where created_at >= v_day_start), 0),
    coalesce(sum(estimated_cost_usd), 0),
    coalesce(bool_or(outcome in ('completed_unpriced','interrupted') or
      (outcome = 'completed' and estimated_cost_usd is null) or
      (outcome = 'started' and created_at < v_now - interval '2 minutes')), false)
  into v_daily_spend, v_monthly_spend, v_unpriced
  from public.ai_usage_events
  where created_at >= v_month_start;

  if v_unpriced then
    return jsonb_build_object('status', 'unpriced_usage');
  end if;
  if v_daily_spend >= p_daily_budget_usd then
    return jsonb_build_object('status', 'daily_budget');
  end if;
  if v_monthly_spend >= p_monthly_budget_usd then
    return jsonb_build_object('status', 'monthly_budget');
  end if;

  insert into public.ai_usage_events(profile_id, model_id, outcome, created_at)
  values (p_profile_id, p_model_id, 'started', v_now)
  returning id into v_id;

  return jsonb_build_object('status', 'reserved', 'usage_event_id', v_id);
end;
$$;

revoke all on function public.reserve_spark_ai_request(uuid,text,integer,integer,numeric,numeric) from public, anon, authenticated;
grant execute on function public.reserve_spark_ai_request(uuid,text,integer,integer,numeric,numeric) to service_role;
