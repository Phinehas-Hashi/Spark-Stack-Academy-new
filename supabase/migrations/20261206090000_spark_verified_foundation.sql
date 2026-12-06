-- Strengthen Founder review against account or institution ownership changes after submission.
create or replace function public.review_spark_verification_application(
  p_application_id uuid, p_actor_profile_id uuid, p_decision text, p_reason text default ''
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_application public.verification_applications%rowtype;
  v_actor_role text;
  v_actor_status text;
  v_applicant_role text;
  v_applicant_status text;
  v_new_status text;
begin
  if p_decision not in ('approved','rejected','more_information_required')
    or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_reason,''))) > 1000
    or (p_decision <> 'approved' and pg_catalog.char_length(pg_catalog.btrim(coalesce(p_reason,''))) < 10) then
    return pg_catalog.jsonb_build_object('status','invalid_input');
  end if;

  select role::text, account_status into v_actor_role, v_actor_status
    from public.profiles where id=p_actor_profile_id;
  if v_actor_role is distinct from 'founder' or v_actor_status is distinct from 'active' then
    return pg_catalog.jsonb_build_object('status','forbidden');
  end if;

  select * into v_application from public.verification_applications
    where id=p_application_id for update;
  if not found then return pg_catalog.jsonb_build_object('status','not_found'); end if;
  if v_application.status not in ('pending','needs_information') then
    return pg_catalog.jsonb_build_object('status','not_reviewable');
  end if;
  if exists (
    select 1 from public.verification_evidence
    where application_id=v_application.id and (upload_status <> 'uploaded' or uploaded_at is null)
  ) or not exists (
    select 1 from public.verification_evidence where application_id=v_application.id
  ) then
    return pg_catalog.jsonb_build_object('status','evidence_incomplete');
  end if;

  select role::text, account_status into v_applicant_role, v_applicant_status
    from public.profiles where id=v_application.applicant_profile_id;
  if v_applicant_status is distinct from 'active' then
    return pg_catalog.jsonb_build_object('status','applicant_inactive');
  end if;

  if v_application.subject_type='profile' and v_applicant_role is distinct from v_application.subject_role then
    return pg_catalog.jsonb_build_object('status','subject_role_changed');
  end if;

  if v_application.subject_type='institution' then
    if v_applicant_role is distinct from 'institution_owner' then
      return pg_catalog.jsonb_build_object('status','applicant_not_owner');
    end if;
    if not exists (
      select 1 from public.institutions i
      where i.id=v_application.subject_institution_id
        and (
          i.created_by=v_application.applicant_profile_id
          or exists (
            select 1 from public.institution_members m
            where m.institution_id=i.id and m.profile_id=v_application.applicant_profile_id
              and m.member_role='owner' and m.status='active'
          )
        )
    ) then
      return pg_catalog.jsonb_build_object('status','applicant_not_owner');
    end if;
  end if;

  v_new_status := case when p_decision='approved' then 'approved'
    when p_decision='rejected' then 'rejected' else 'needs_information' end;

  if p_decision='approved' then
    if v_application.subject_profile_id is not null then
      insert into public.verification_records (
        subject_type,subject_profile_id,subject_role,status,level,internally_assigned,
        issued_at,expires_at,approved_by,source_application_id
      ) values (
        'profile',v_application.subject_profile_id,v_application.subject_role,'verified','basic',false,
        pg_catalog.now(),pg_catalog.now()+interval '12 months',p_actor_profile_id,v_application.id
      )
      on conflict (subject_profile_id) where subject_profile_id is not null do update set
        subject_role=excluded.subject_role,status='verified',level='basic',internally_assigned=false,
        issued_at=excluded.issued_at,expires_at=excluded.expires_at,suspended_at=null,revoked_at=null,
        approved_by=excluded.approved_by,source_application_id=excluded.source_application_id,updated_at=pg_catalog.now();
    else
      insert into public.verification_records (
        subject_type,subject_institution_id,subject_role,status,level,internally_assigned,
        issued_at,expires_at,approved_by,source_application_id
      ) values (
        'institution',v_application.subject_institution_id,'institution','verified','basic',false,
        pg_catalog.now(),pg_catalog.now()+interval '12 months',p_actor_profile_id,v_application.id
      )
      on conflict (subject_institution_id) where subject_institution_id is not null do update set
        subject_role='institution',status='verified',level='basic',internally_assigned=false,
        issued_at=excluded.issued_at,expires_at=excluded.expires_at,suspended_at=null,revoked_at=null,
        approved_by=excluded.approved_by,source_application_id=excluded.source_application_id,updated_at=pg_catalog.now();
    end if;
  end if;

  update public.verification_applications set status=v_new_status,
    decided_at=case when p_decision='more_information_required' then null else pg_catalog.now() end,
    updated_at=pg_catalog.now() where id=v_application.id;

  insert into public.verification_reviews(application_id,reviewer_profile_id,decision,reason)
    values(v_application.id,p_actor_profile_id,p_decision,pg_catalog.btrim(coalesce(p_reason,'')));
  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
    values(p_actor_profile_id,'spark_verification_'||p_decision,'verification_applications',v_application.id::text,
      pg_catalog.jsonb_build_object('subject_type',v_application.subject_type,'subject_role',v_application.subject_role,'reason',pg_catalog.btrim(coalesce(p_reason,''))));
  return pg_catalog.jsonb_build_object('status',v_new_status,'application_id',v_application.id);
end;
$$;
