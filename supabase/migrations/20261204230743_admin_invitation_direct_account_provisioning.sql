create or replace function public.accept_admin_invitation(
  p_token_hash text,
  p_firebase_uid text,
  p_email text,
  p_full_name text,
  p_country text,
  p_region text,
  p_terms_accepted boolean,
  p_privacy_accepted boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_invitation public.admin_invitations%rowtype;
  v_profile_id uuid;
  v_now timestamptz := pg_catalog.now();
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;

  if p_token_hash is null or length(p_token_hash) <> 64
     or p_firebase_uid is null or length(p_firebase_uid) < 1
     or p_email is null or p_email <> lower(btrim(p_email))
     or p_full_name is null or length(btrim(p_full_name)) < 2 or length(btrim(p_full_name)) > 100
     or p_country is null or length(btrim(p_country)) < 2 or length(btrim(p_country)) > 80
     or p_region is null or length(btrim(p_region)) < 2 or length(btrim(p_region)) > 100
     or p_terms_accepted is distinct from true
     or p_privacy_accepted is distinct from true then
    raise exception 'INVALID_ADMIN_PROFILE';
  end if;

  select * into v_invitation
  from public.admin_invitations
  where token_hash = p_token_hash
    and email = p_email
    and role = 'admin'
    and accepted_at is null
    and revoked_at is null
    and expires_at > v_now
  for update;

  if not found then
    raise exception 'ADMIN_INVITATION_INVALID';
  end if;

  if exists(select 1 from public.profiles where firebase_uid = p_firebase_uid)
     or exists(select 1 from public.profiles where lower(email) = p_email) then
    raise exception 'ACADEMY_PROFILE_ALREADY_EXISTS';
  end if;

  insert into public.profiles(
    firebase_uid,email,full_name,role,account_status,country,region,
    location_locked_at,terms_accepted_at,privacy_accepted_at
  )
  values(
    p_firebase_uid,p_email,btrim(p_full_name),'admin','active',btrim(p_country),btrim(p_region),
    v_now,v_now,v_now
  )
  returning id into v_profile_id;

  update public.admin_invitations
  set accepted_at = v_now, accepted_profile_id = v_profile_id
  where id = v_invitation.id;

  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
  values
    (v_invitation.invited_by,'founder_admin_granted','profiles',v_profile_id::text,
      pg_catalog.jsonb_build_object('email',p_email,'invitation_id',v_invitation.id)),
    (v_profile_id,'admin_invitation_accepted','profiles',v_profile_id::text,
      pg_catalog.jsonb_build_object('invitation_id',v_invitation.id,'email',p_email));

  return pg_catalog.jsonb_build_object('ok',true,'profile_id',v_profile_id,'role','admin');
end;
$function$;

revoke all on function public.accept_admin_invitation(text,text,text,text,text,text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.accept_admin_invitation(text,text,text,text,text,text,boolean,boolean) to service_role;
