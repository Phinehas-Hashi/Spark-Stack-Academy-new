-- Keep newly authored practical assignments attached to the release that first publishes them.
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
  select * into v_course from public.courses where id = p_course_id for update;
  if not found then raise exception 'course_not_found'; end if;
  if v_course.status::text not in ('under_review','submitted') then raise exception 'course_not_ready_for_publication'; end if;
  select count(*) into v_modules from public.course_modules where course_id = p_course_id;
  select count(*) into v_lessons from public.course_lessons where course_id = p_course_id;
  if v_modules < 1 or v_lessons < 1 then raise exception 'course_content_incomplete'; end if;
  select coalesce(max(version_number), 0) + 1 into v_version_number from public.course_versions where course_id = p_course_id;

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
      from public.assignments a
      where a.course_id = p_course_id and a.status = 'published' and a.course_version_id is null
    ), '[]'::jsonb)
  ) into v_snapshot;

  insert into public.course_versions(
    course_id, version_number, title, description, level, delivery_mode,
    price_kes, content_snapshot, created_by, published_at
  ) values (
    p_course_id, v_version_number, v_course.title, coalesce(v_course.description,''),
    v_course.level, v_course.delivery_mode, v_course.price_kes, v_snapshot,
    coalesce(p_actor_id, v_course.instructor_id), now()
  ) returning id into v_version_id;

  update public.assignments set course_version_id = v_version_id
  where course_id = p_course_id and status = 'published' and course_version_id is null;

  update public.courses set status = 'published', published_at = now(),
    updated_at = now(), current_published_version_id = v_version_id
  where id = p_course_id;

  return jsonb_build_object('course_id', p_course_id, 'course_version_id', v_version_id,
    'version_number', v_version_number, 'module_count', v_modules, 'lesson_count', v_lessons);
end;
$$;
revoke all on function public.publish_course_version(uuid,uuid) from public, anon, authenticated;
grant execute on function public.publish_course_version(uuid,uuid) to service_role;

create or replace function public.pin_certificate_course_version()
returns trigger
language plpgsql
set search_path = ''
as $$
declare v_version uuid; v_course uuid;
begin
  select course_version_id, course_id into v_version, v_course
  from public.enrollments where id = new.enrollment_id and student_id = new.student_id;
  if v_course is null or v_course <> new.course_id then
    raise exception 'certificate_enrollment_course_mismatch';
  end if;
  if new.course_version_id is null then new.course_version_id := v_version; end if;
  if new.course_version_id <> v_version then raise exception 'certificate_course_version_mismatch'; end if;
  return new;
end;
$$;
revoke all on function public.pin_certificate_course_version() from public, anon, authenticated;
drop trigger if exists certificates_pin_course_version on public.certificates;
create trigger certificates_pin_course_version
before insert or update of enrollment_id, student_id, course_id, course_version_id on public.certificates
for each row execute function public.pin_certificate_course_version();
