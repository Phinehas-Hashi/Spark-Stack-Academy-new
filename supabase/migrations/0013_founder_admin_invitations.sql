create table if not exists public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email))),
  role text not null default 'admin' check (role = 'admin'),
  token_hash text not null unique,
  invited_by uuid not null references public.profiles(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_profile_id uuid references public.profiles(id),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create index if not exists admin_invitations_email_created_idx
  on public.admin_invitations(email, created_at desc);

create index if not exists admin_invitations_pending_idx
  on public.admin_invitations(expires_at)
  where accepted_at is null and revoked_at is null;

alter table public.admin_invitations enable row level security;