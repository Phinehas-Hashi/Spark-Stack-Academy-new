create table if not exists public.spark_ai_conversations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  portal text not null check (portal in ('student', 'instructor', 'institution', 'admin', 'founder')),
  title text not null default 'New conversation' check (char_length(title) between 1 and 120),
  context jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.spark_ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.spark_ai_conversations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 24000),
  model text,
  created_at timestamptz not null default now()
);

create index if not exists spark_ai_conversations_owner_portal_activity_idx
  on public.spark_ai_conversations (profile_id, portal, status, last_message_at desc);

create index if not exists spark_ai_messages_conversation_created_idx
  on public.spark_ai_messages (conversation_id, created_at asc);

create index if not exists spark_ai_messages_owner_created_idx
  on public.spark_ai_messages (profile_id, created_at desc);

alter table public.spark_ai_conversations enable row level security;
alter table public.spark_ai_messages enable row level security;

revoke all on table public.spark_ai_conversations from public, anon, authenticated;
revoke all on table public.spark_ai_messages from public, anon, authenticated;
grant all on table public.spark_ai_conversations to service_role;
grant all on table public.spark_ai_messages to service_role;
