-- Learning Studio: attach assessments to lessons/modules and track publication time.
-- Existing rows remain valid; all new relations are nullable and course-scoped.
alter table public.assignments
  add column if not exists lesson_id uuid,
  add column if not exists module_id uuid,
  add column if not exists published_at timestamptz;

alter table public.quizzes
  add column if not exists lesson_id uuid,
  add column if not exists module_id uuid,
  add column if not exists published_at timestamptz;

update public.assignments set published_at = created_at
where status = 'published' and published_at is null;

update public.quizzes set published_at = created_at
where status = 'published' and published_at is null;

alter table public.assignments alter column status set default 'draft';
alter table public.quizzes alter column status set default 'draft';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'assignments_lesson_course_fk') then
    alter table public.assignments add constraint assignments_lesson_course_fk
      foreign key (lesson_id, course_id) references public.course_lessons(id, course_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'assignments_module_course_fk') then
    alter table public.assignments add constraint assignments_module_course_fk
      foreign key (module_id, course_id) references public.course_modules(id, course_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quizzes_lesson_course_fk') then
    alter table public.quizzes add constraint quizzes_lesson_course_fk
      foreign key (lesson_id, course_id) references public.course_lessons(id, course_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quizzes_module_course_fk') then
    alter table public.quizzes add constraint quizzes_module_course_fk
      foreign key (module_id, course_id) references public.course_modules(id, course_id) on delete cascade;
  end if;
end $$;

create index if not exists assignments_course_lesson_status_idx
  on public.assignments(course_id, lesson_id, status);
create index if not exists assignments_course_module_status_idx
  on public.assignments(course_id, module_id, status);
create index if not exists quizzes_course_lesson_status_idx
  on public.quizzes(course_id, lesson_id, status);
create index if not exists quizzes_course_module_status_idx
  on public.quizzes(course_id, module_id, status);

alter table public.assignments enable row level security;
alter table public.quizzes enable row level security;
