alter table public.institution_invitations
  drop constraint if exists institution_invitations_member_role_check;
alter table public.institution_invitations
  add constraint institution_invitations_member_role_check
  check (member_role in ('admin','department_manager','finance_manager','moderator','instructor','staff','student'));