-- Instructor calendar events and explicit assignment submission windows.
-- All timestamps are stored as timestamptz; UI inputs are interpreted in Africa/Nairobi.
alter table public.assignments
  add column if not exists submission_opens_at timestamptz,
  add column if not exists allow_late_submissions boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'assignments_submission_window_valid'
  ) then
    alter table public.assignments
      add constraint assignments_submission_window_valid
      check (
        submission_opens_at is null
        or due_at is null
        or submission_opens_at < due_at
      );
  end if;
end $$;

create index if not exists assignments_instructor_calendar_idx
  on public.assignments (instructor_id, status, due_at);

create table if not exists public.instructor_calendar_events (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  event_type text not null default 'teaching_session'
    check (event_type in ('teaching_session','office_hours','personal','other')),
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint instructor_calendar_event_time_valid check (ends_at > starts_at)
);

alter table public.instructor_calendar_events enable row level security;

create index if not exists instructor_calendar_events_owner_start_idx
  on public.instructor_calendar_events (instructor_id, starts_at);
