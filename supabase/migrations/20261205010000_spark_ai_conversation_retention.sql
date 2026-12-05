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
