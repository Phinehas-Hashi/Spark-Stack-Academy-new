create table if not exists public.institution_invitations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  email text not null,
  member_role text not null check (member_role in ('admin','moderator','instructor','staff','student')),
  token_hash text not null unique,
  invited_by uuid not null references public.profiles(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint institution_invitation_email_normalized check (email = lower(btrim(email)))
);

create index if not exists institution_invitations_workspace_created_idx
  on public.institution_invitations(institution_id, created_at desc);
create unique index if not exists institution_invitation_one_pending_email_role
  on public.institution_invitations(institution_id, email, member_role)
  where accepted_at is null and revoked_at is null;

alter table public.institution_invitations enable row level security;
revoke all on public.institution_invitations from public, anon, authenticated;
grant all on public.institution_invitations to service_role;

create or replace function public.create_institution_invitation(
  p_institution_id uuid, p_email text, p_member_role text, p_token_hash text,
  p_expires_at timestamptz, p_actor_profile_id uuid
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_member public.institution_members%rowtype;
  v_target public.profiles%rowtype;
  v_institution public.institutions%rowtype;
  v_invitation_id uuid;
begin
  select * into v_member from public.institution_members
   where institution_id=p_institution_id and profile_id=p_actor_profile_id and status='active';
  if not found or v_member.member_role not in ('owner','admin') then
    return jsonb_build_object('status','forbidden');
  end if;
  if p_member_role not in ('admin','moderator','instructor','staff','student') then
    return jsonb_build_object('status','invalid_role');
  end if;
  if p_member_role='admin' and v_member.member_role <> 'owner' then
    return jsonb_build_object('status','forbidden_role');
  end if;
  select * into v_institution from public.institutions where id=p_institution_id;
  if not found or v_institution.application_status <> 'approved' then
    return jsonb_build_object('status','institution_not_approved');
  end if;
  select * into v_target from public.profiles where lower(email)=lower(btrim(p_email)) and account_status='active';
  if not found then return jsonb_build_object('status','target_not_found'); end if;
  if (p_member_role='instructor' and v_target.role::text <> 'instructor')
     or (p_member_role='student' and v_target.role::text <> 'student')
     or (p_member_role in ('admin','moderator','staff') and v_target.role::text not in ('institution_owner','institution_staff')) then
    return jsonb_build_object('status','role_mismatch');
  end if;
  if exists(select 1 from public.institution_members
    where institution_id=p_institution_id and profile_id=v_target.id and status='active') then
    return jsonb_build_object('status','already_member');
  end if;

  update public.institution_invitations
    set revoked_at=now()
    where institution_id=p_institution_id and email=lower(btrim(p_email))
      and member_role=p_member_role and accepted_at is null and revoked_at is null;

  insert into public.institution_invitations(
    institution_id,email,member_role,token_hash,invited_by,expires_at
  ) values (
    p_institution_id,lower(btrim(p_email)),p_member_role,p_token_hash,p_actor_profile_id,p_expires_at
  ) returning id into v_invitation_id;

  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
  values(p_actor_profile_id,'institution_invitation_created','institution_invitations',v_invitation_id::text,
    jsonb_build_object('institution_id',p_institution_id,'email',lower(btrim(p_email)),'member_role',p_member_role,'expires_at',p_expires_at));
  return jsonb_build_object('status','created','invitation_id',v_invitation_id);
end;
$$;

create or replace function public.accept_institution_invitation(
  p_token_hash text, p_profile_id uuid, p_email text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.institution_invitations%rowtype;
  v_profile public.profiles%rowtype;
begin
  select * into v_inv from public.institution_invitations
    where token_hash=p_token_hash for update;
  if not found then return jsonb_build_object('status','invalid_token'); end if;
  if v_inv.accepted_at is not null then return jsonb_build_object('status','already_accepted'); end if;
  if v_inv.revoked_at is not null then return jsonb_build_object('status','revoked'); end if;
  if v_inv.expires_at <= now() then return jsonb_build_object('status','expired'); end if;
  if lower(v_inv.email) <> lower(btrim(coalesce(p_email,''))) then
    return jsonb_build_object('status','email_mismatch');
  end if;
  select * into v_profile from public.profiles where id=p_profile_id and lower(email)=lower(v_inv.email) and account_status='active';
  if not found then return jsonb_build_object('status','profile_mismatch'); end if;
  if (v_inv.member_role='instructor' and v_profile.role::text <> 'instructor')
     or (v_inv.member_role='student' and v_profile.role::text <> 'student')
     or (v_inv.member_role in ('admin','moderator','staff') and v_profile.role::text not in ('institution_owner','institution_staff')) then
    return jsonb_build_object('status','role_mismatch');
  end if;
  if not exists(select 1 from public.institutions where id=v_inv.institution_id and application_status='approved') then
    return jsonb_build_object('status','institution_unavailable');
  end if;

  update public.institution_invitations set accepted_at=now() where id=v_inv.id and accepted_at is null and revoked_at is null;
  if not found then return jsonb_build_object('status','already_accepted'); end if;

  insert into public.institution_members(institution_id,profile_id,member_role,status)
  values(v_inv.institution_id,p_profile_id,v_inv.member_role,'active')
  on conflict(institution_id,profile_id)
  do update set member_role=excluded.member_role,status='active';

  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
  values(p_profile_id,'institution_invitation_accepted','institution_invitations',v_inv.id::text,
    jsonb_build_object('institution_id',v_inv.institution_id,'member_role',v_inv.member_role));
  insert into public.notifications(recipient_id,notification_type,title,body,action_url,metadata)
  values(v_inv.invited_by,'institution_invitation_accepted','Institution invitation accepted',
    v_profile.full_name || ' accepted the ' || v_inv.member_role || ' invitation.',
    '/institution',jsonb_build_object('institution_id',v_inv.institution_id,'member_profile_id',p_profile_id));
  return jsonb_build_object('status','accepted','institution_id',v_inv.institution_id,'member_role',v_inv.member_role);
end;
$$;

create or replace function public.revoke_institution_invitation(
  p_invitation_id uuid, p_actor_profile_id uuid
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.institution_invitations%rowtype;
  v_member public.institution_members%rowtype;
begin
  select * into v_inv from public.institution_invitations where id=p_invitation_id for update;
  if not found then return jsonb_build_object('status','not_found'); end if;
  select * into v_member from public.institution_members
    where institution_id=v_inv.institution_id and profile_id=p_actor_profile_id and status='active';
  if not found or v_member.member_role not in ('owner','admin') then return jsonb_build_object('status','forbidden'); end if;
  if v_inv.member_role='admin' and v_member.member_role <> 'owner' then return jsonb_build_object('status','forbidden_role'); end if;
  if v_inv.accepted_at is not null or v_inv.revoked_at is not null then return jsonb_build_object('status','not_pending'); end if;
  update public.institution_invitations set revoked_at=now() where id=v_inv.id;
  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
  values(p_actor_profile_id,'institution_invitation_revoked','institution_invitations',v_inv.id::text,
    jsonb_build_object('institution_id',v_inv.institution_id,'email',v_inv.email,'member_role',v_inv.member_role));
  return jsonb_build_object('status','revoked');
end;
$$;

revoke all on function public.create_institution_invitation(uuid,text,text,text,timestamptz,uuid) from public,anon,authenticated;
revoke all on function public.accept_institution_invitation(text,uuid,text) from public,anon,authenticated;
revoke all on function public.revoke_institution_invitation(uuid,uuid) from public,anon,authenticated;
grant execute on function public.create_institution_invitation(uuid,text,text,text,timestamptz,uuid) to service_role;
grant execute on function public.accept_institution_invitation(text,uuid,text) to service_role;
grant execute on function public.revoke_institution_invitation(uuid,uuid) to service_role;
