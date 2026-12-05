-- Atomic publication of immutable course releases.
-- The first course-version migration is intentionally followed by this workflow migration.
create or replace function public.publish_course_version(p_course_id uuid, p_actor_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course public.courses%rowtype;
  v_version_id uuid;
  v_version_number integer;
  v_modules integer;
  v_lessons integer;
  v_snapshot jsonb;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service_role_required';
  end if;

  select * into v_course
  from public.courses
  where id = p_course_id
  for update;

  if not found then raise exception 'course_not_found'; end if;
  if v_course.status::text not in ('under_review','submitted') then
    raise exception 'course_not_ready_for_publication';
  end if;

  select count(*) into v_modules from public.course_modules where course_id = p_course_id;
  select count(*) into v_lessons from public.course_lessons where course_id = p_course_id;
  if v_modules < 1 or v_lessons < 1 then raise exception 'course_content_incomplete'; end if;

  select coalesce(max(version_number), 0) + 1 into v_version_number
  from public.course_versions where course_id = p_course_id;

  select jsonb_build_object(
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'title', m.title, 'position', m.position,
        'lessons', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', l.id, 'title', l.title, 'position', l.position,
            'content_type', l.content_type, 'content', l.content, 'is_preview', l.is_preview
          ) order by l.position, l.created_at)
          from public.course_lessons l where l.module_id = m.id and l.course_id = p_course_id
        ), '[]'::jsonb)
      ) order by m.position, m.created_at)
      from public.course_modules m where m.course_id = p_course_id
    ), '[]'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'title', a.title, 'instructions', a.instructions,
        'due_at', a.due_at, 'max_score', a.max_score
      ) order by a.created_at, a.id)
      from public.assignments a where a.course_id = p_course_id and a.status = 'published'
    ), '[]'::jsonb)
  ) into v_snapshot;

  insert into public.course_versions(
    course_id, version_number, title, description, level, delivery_mode,
    price_kes, content_snapshot, created_by, published_at
  ) values (
    p_course_id, v_version_number, v_course.title, coalesce(v_course.description,''),
    v_course.level, v_course.delivery_mode, v_course.price_kes,
    v_snapshot, coalesce(p_actor_id, v_course.instructor_id), now()
  ) returning id into v_version_id;

  update public.courses
  set status = 'published',
      published_at = now(),
      updated_at = now(),
      current_published_version_id = v_version_id
  where id = p_course_id;

  return jsonb_build_object('course_id', p_course_id, 'course_version_id', v_version_id,
    'version_number', v_version_number, 'module_count', v_modules, 'lesson_count', v_lessons);
end;
$$;

revoke all on function public.publish_course_version(uuid,uuid) from public, anon, authenticated;
grant execute on function public.publish_course_version(uuid,uuid) to service_role;

-- A newly created free enrolment is pinned to the exact currently published release.
create or replace function public.pin_enrollment_course_version()
returns trigger
language plpgsql
set search_path = ''
as $$
declare v_version uuid;
begin
  if new.course_version_id is null then
    select current_published_version_id into v_version
    from public.courses where id = new.course_id and status::text = 'published';
    if v_version is null then raise exception 'published_course_release_required'; end if;
    new.course_version_id := v_version;
  end if;
  return new;
end;
$$;
revoke all on function public.pin_enrollment_course_version() from public, anon, authenticated;
drop trigger if exists enrollments_pin_course_version on public.enrollments;
create trigger enrollments_pin_course_version
before insert on public.enrollments
for each row execute function public.pin_enrollment_course_version();

-- Progress rows inherit the enrolment's release and cannot point at another release.
create or replace function public.pin_progress_course_version()
returns trigger
language plpgsql
set search_path = ''
as $$
declare v_version uuid; v_course uuid;
begin
  select course_version_id, course_id into v_version, v_course
  from public.enrollments where id = new.enrollment_id;
  if v_course is null or v_course <> new.course_id then raise exception 'progress_enrollment_course_mismatch'; end if;
  if new.course_version_id is null then new.course_version_id := v_version; end if;
  if new.course_version_id <> v_version then raise exception 'progress_course_version_mismatch'; end if;
  return new;
end;
$$;
revoke all on function public.pin_progress_course_version() from public, anon, authenticated;
drop trigger if exists course_progress_pin_version on public.course_progress;
create trigger course_progress_pin_version
before insert or update on public.course_progress
for each row execute function public.pin_progress_course_version();

create or replace function public.prevent_published_course_content_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare v_course_id uuid; v_status text;
begin
  v_course_id := case when tg_op = 'DELETE' then old.course_id else new.course_id end;
  select status::text into v_status from public.courses where id = v_course_id;
  if v_status = 'published' then raise exception 'published_course_content_is_locked'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.prevent_published_course_content_mutation() from public, anon, authenticated;
drop trigger if exists lock_published_course_modules on public.course_modules;
create trigger lock_published_course_modules before insert or update or delete on public.course_modules
for each row execute function public.prevent_published_course_content_mutation();
drop trigger if exists lock_published_course_lessons on public.course_lessons;
create trigger lock_published_course_lessons before insert or update or delete on public.course_lessons
for each row execute function public.prevent_published_course_content_mutation();

