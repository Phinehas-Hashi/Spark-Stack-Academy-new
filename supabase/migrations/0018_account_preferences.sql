-- Per-account notification and workspace preferences.
-- Access is server-only: Firebase session verification happens in the Next.js API.
create table if not exists public.account_preferences (
  firebase_uid text primary key,
  notification_preferences jsonb not null default '{"in_app":true,"email":false,"course_updates":true,"assignment_updates":true,"payment_updates":true,"announcements":true,"security_alerts":true,"maintenance_alerts":true,"weekly_digest":false}'::jsonb,
  appearance jsonb not null default '{"theme":"system","compact_mode":false}'::jsonb,
  timezone text not null default 'Africa/Nairobi',
  updated_at timestamptz not null default now(),
  constraint account_preferences_timezone_length check (char_length(timezone) between 1 and 80)
);

alter table public.account_preferences enable row level security;
revoke all on table public.account_preferences from anon, authenticated;
grant all on table public.account_preferences to service_role;

create policy "Service role manages account preferences"
  on public.account_preferences
  for all
  to service_role
  using (true)
  with check (true);

create index if not exists account_preferences_updated_at_idx
  on public.account_preferences(updated_at desc);
