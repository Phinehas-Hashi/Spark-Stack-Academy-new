-- Immutable, version-pinned course releases.
-- This migration establishes the data model only. Publishing workflow/API changes
-- must be deployed separately before course edits begin creating new releases.

create table if not exists public.course_versions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  title text not null,
  description text not null default '',
  level text,
  delivery_mode text,
  price_kes numeric not null check (price_kes >= 0),
  content_snapshot jsonb not null check (jsonb_typeof(content_snapshot) = 'object'),
  created_by uuid not null references public.profiles(id) on delete restrict,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (course_id, version_number),
  unique (id, course_id)
);

alter table public.courses
  add column if not exists current_published_version_id uuid;

-- Backfill one initial immutable release for every course already published.
insert into public.course_versions (
  course_id, version_number, title, description, level, delivery_mode,
  price_kes, content_snapshot, created_by, published_at
)
select
  c.id,
  1,
  c.title,
  c.description,
  c.level,
  c.delivery_mode,
  c.price_kes,
  jsonb_build_object(
    'modules',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'title', m.title,
          'position', m.position,
          'lessons', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', l.id,
                'title', l.title,
                'content_type', l.content_type,
                'content', l.content,
                'position', l.position,
                'is_preview', l.is_preview
              ) order by l.position, l.created_at
            )
            from public.course_lessons l
            where l.module_id = m.id and l.course_id = c.id
          ), '[]'::jsonb)
        ) order by m.position, m.created_at
      )
      from public.course_modules m
      where m.course_id = c.id
    ), '[]'::jsonb),
    'assignments',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'title', a.title,
          'instructions', a.instructions,
          'due_at', a.due_at,
          'max_score', a.max_score,
          'status', a.status
        ) order by a.created_at, a.id
      )
      from public.assignments a
      where a.course_id = c.id and a.status = 'published'
    ), '[]'::jsonb)
  ),
  c.instructor_id,
  coalesce(c.published_at, c.created_at)
from public.courses c
where c.status::text = 'published'
on conflict (course_id, version_number) do nothing;

update public.courses c
set current_published_version_id = v.id
from public.course_versions v
where v.course_id = c.id
  and v.version_number = 1
  and c.status::text = 'published'
  and c.current_published_version_id is null;

alter table public.courses
  add constraint courses_current_version_course_fk
  foreign key (current_published_version_id, id)
  references public.course_versions(id, course_id)
  deferrable initially immediate;

alter table public.enrollments
  add column if not exists course_version_id uuid;

update public.enrollments e
set course_version_id = c.current_published_version_id
from public.courses c
where c.id = e.course_id
  and e.course_version_id is null
  and c.current_published_version_id is not null;

alter table public.course_progress
  add column if not exists course_version_id uuid;

update public.course_progress p
set course_version_id = e.course_version_id
from public.enrollments e
where e.id = p.enrollment_id
  and p.course_version_id is null
  and e.course_version_id is not null;

alter table public.assignments
  add column if not exists course_version_id uuid;

update public.assignments a
set course_version_id = c.current_published_version_id
from public.courses c
where c.id = a.course_id
  and a.course_version_id is null
  and c.current_published_version_id is not null;

alter table public.certificates
  add column if not exists course_version_id uuid;

update public.certificates cert
set course_version_id = e.course_version_id
from public.enrollments e
where e.id = cert.enrollment_id
  and cert.course_version_id is null
  and e.course_version_id is not null;

alter table public.enrollments
  add constraint enrollments_course_version_course_fk
  foreign key (course_version_id, course_id)
  references public.course_versions(id, course_id);

alter table public.course_progress
  add constraint course_progress_course_version_fk
  foreign key (course_version_id, course_id)
  references public.course_versions(id, course_id);

alter table public.assignments
  add constraint assignments_course_version_fk
  foreign key (course_version_id, course_id)
  references public.course_versions(id, course_id);

alter table public.certificates
  add constraint certificates_course_version_fk
  foreign key (course_version_id, course_id)
  references public.course_versions(id, course_id);

create index if not exists course_versions_course_version_idx
  on public.course_versions(course_id, version_number desc);
create index if not exists enrollments_course_version_idx
  on public.enrollments(course_version_id);
create index if not exists course_progress_version_idx
  on public.course_progress(course_version_id);
create index if not exists assignments_course_version_idx
  on public.assignments(course_version_id);
create index if not exists certificates_course_version_idx
  on public.certificates(course_version_id);

alter table public.course_versions enable row level security;
revoke all on table public.course_versions from public, anon, authenticated;
grant select, insert on table public.course_versions to service_role;

-- Published release content must never be edited or deleted in place.
create or replace function public.prevent_course_version_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'course_version_is_immutable';
end;
$$;

revoke all on function public.prevent_course_version_mutation() from public, anon, authenticated;
create trigger course_versions_immutable
before update or delete on public.course_versions
for each row execute function public.prevent_course_version_mutation();

comment on table public.course_versions is
  'Immutable snapshots of published course content. Enrolments, progress, assignments and certificates reference an exact release.';
comment on column public.enrollments.course_version_id is
  'The immutable course release purchased or assigned to this enrolment.';
comment on column public.course_progress.course_version_id is
  'The exact course release against which this progress was recorded.';
comment on column public.assignments.course_version_id is
  'The immutable course release containing this assignment.';
comment on column public.certificates.course_version_id is
  'The exact immutable course release certified by this credential.';
