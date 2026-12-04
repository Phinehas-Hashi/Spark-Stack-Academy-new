
create table if not exists public.institution_fee_catalog_history(
 id uuid primary key default gen_random_uuid(), fee_catalog_id uuid, fee_key text not null,
 previous_amount_kes numeric(12,2), new_amount_kes numeric(12,2) not null,
 changed_by uuid references public.profiles(id),
 action text not null check(action in ('created','price_changed','activated','deactivated','details_changed')),
 created_at timestamptz not null default now()
);
alter table public.institution_fee_catalog_history enable row level security;
revoke all on public.institution_fee_catalog_history from anon,authenticated;
grant all on public.institution_fee_catalog_history to service_role;
create or replace function private.capture_institution_fee_history()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
declare v_action text; v_previous numeric(12,2);
begin
 if tg_op='INSERT' then v_action:='created'; v_previous:=null;
 else v_previous:=old.amount_kes;
  if old.amount_kes is distinct from new.amount_kes then v_action:='price_changed';
  elsif old.is_active is distinct from new.is_active then v_action:=case when new.is_active then 'activated' else 'deactivated' end;
  else v_action:='details_changed'; end if;
 end if;
 insert into public.institution_fee_catalog_history(fee_catalog_id,fee_key,previous_amount_kes,new_amount_kes,changed_by,action)
 values(new.id,new.fee_key,v_previous,new.amount_kes,coalesce(new.updated_by,new.created_by),v_action);
 return new;
end; $$;
drop trigger if exists institution_fee_catalog_history_capture on public.institution_fee_catalog;
create trigger institution_fee_catalog_history_capture after insert or update on public.institution_fee_catalog for each row execute function private.capture_institution_fee_history();
create or replace function private.prevent_institution_fee_history_mutation()
returns trigger language plpgsql set search_path=pg_catalog as $$ begin raise exception 'Institution fee history is append-only.'; end; $$;
drop trigger if exists institution_fee_history_append_only on public.institution_fee_catalog_history;
create trigger institution_fee_history_append_only before update or delete on public.institution_fee_catalog_history for each row execute function private.prevent_institution_fee_history_mutation();
