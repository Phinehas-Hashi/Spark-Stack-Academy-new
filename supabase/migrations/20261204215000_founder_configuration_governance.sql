create table if not exists public.founder_configuration (
  config_key text primary key check (config_key ~ '^[a-z_]{2,40}$'),
  config_value jsonb not null,
  description text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
create table if not exists public.founder_configuration_history (
  id uuid primary key default gen_random_uuid(),
  config_key text not null,
  previous_value jsonb,
  new_value jsonb not null,
  changed_by uuid references public.profiles(id) on delete set null,
  reason text not null,
  change_type text not null default 'updated' check (change_type in ('updated','restored')),
  created_at timestamptz not null default now()
);
create index if not exists founder_configuration_history_created_idx on public.founder_configuration_history(created_at desc);
create index if not exists founder_configuration_history_key_idx on public.founder_configuration_history(config_key,created_at desc);
create table if not exists public.founder_configuration_snapshots (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 3 and 100),
  snapshot jsonb not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.founder_configuration_change_requests (
  id uuid primary key default gen_random_uuid(),
  config_key text not null,
  proposed_value jsonb not null,
  previous_value jsonb,
  reason text not null check (char_length(reason) between 10 and 500),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_by uuid references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists founder_configuration_requests_pending_idx on public.founder_configuration_change_requests(status,created_at desc);
alter table public.founder_configuration enable row level security;
alter table public.founder_configuration_history enable row level security;
alter table public.founder_configuration_snapshots enable row level security;
alter table public.founder_configuration_change_requests enable row level security;
revoke all on public.founder_configuration,public.founder_configuration_history,public.founder_configuration_snapshots,public.founder_configuration_change_requests from public,anon,authenticated;
grant all on public.founder_configuration,public.founder_configuration_history,public.founder_configuration_snapshots,public.founder_configuration_change_requests to service_role;
create or replace function public.save_founder_configuration(p_config_key text,p_config_value jsonb,p_actor uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_previous jsonb;
begin
 if p_config_key !~ '^[a-z_]{2,40}$' or pg_catalog.length(pg_catalog.btrim(coalesce(p_reason,'')))<10 or pg_catalog.octet_length(p_config_value::text)>20000 then return pg_catalog.jsonb_build_object('status','invalid_input'); end if;
 select config_value into v_previous from public.founder_configuration where config_key=p_config_key for update;
 insert into public.founder_configuration(config_key,config_value,description,updated_by,updated_at) values(p_config_key,p_config_value,'Founder-managed platform configuration',p_actor,pg_catalog.now())
 on conflict(config_key) do update set config_value=excluded.config_value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 insert into public.founder_configuration_history(config_key,previous_value,new_value,changed_by,reason) values(p_config_key,v_previous,p_config_value,p_actor,pg_catalog.btrim(p_reason));
 insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata) values(p_actor,'founder_configuration_updated','founder_configuration',p_config_key,pg_catalog.jsonb_build_object('reason',pg_catalog.btrim(p_reason)));
 return pg_catalog.jsonb_build_object('status','saved');
end; $$;
create or replace function public.approve_founder_configuration_request(p_request_id uuid,p_actor uuid,p_decision text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_request public.founder_configuration_change_requests%rowtype; v_entry record; v_previous jsonb;
begin
 if p_decision not in ('approved','rejected') then return pg_catalog.jsonb_build_object('status','invalid_decision'); end if;
 select * into v_request from public.founder_configuration_change_requests where id=p_request_id for update;
 if not found then return pg_catalog.jsonb_build_object('status','not_found'); end if;
 if v_request.status<>'pending' then return pg_catalog.jsonb_build_object('status','not_pending'); end if;
 if p_decision='approved' then
  if v_request.config_key='*' then
   for v_entry in select key,value from pg_catalog.jsonb_each(v_request.proposed_value) loop
    select config_value into v_previous from public.founder_configuration where config_key=v_entry.key for update;
    insert into public.founder_configuration(config_key,config_value,description,updated_by,updated_at) values(v_entry.key,v_entry.value,'Restored from Founder configuration snapshot',p_actor,pg_catalog.now())
    on conflict(config_key) do update set config_value=excluded.config_value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
    insert into public.founder_configuration_history(config_key,previous_value,new_value,changed_by,reason,change_type) values(v_entry.key,v_previous,v_entry.value,p_actor,v_request.reason,'restored');
   end loop;
  else
   select config_value into v_previous from public.founder_configuration where config_key=v_request.config_key for update;
   insert into public.founder_configuration(config_key,config_value,description,updated_by,updated_at) values(v_request.config_key,v_request.proposed_value,'Founder-managed platform configuration',p_actor,pg_catalog.now())
   on conflict(config_key) do update set config_value=excluded.config_value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
   insert into public.founder_configuration_history(config_key,previous_value,new_value,changed_by,reason) values(v_request.config_key,v_previous,v_request.proposed_value,p_actor,v_request.reason);
  end if;
 end if;
 update public.founder_configuration_change_requests set status=p_decision,reviewed_by=p_actor,reviewed_at=pg_catalog.now() where id=p_request_id;
 insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata) values(p_actor,'founder_configuration_change_'||p_decision,'founder_configuration_change_requests',p_request_id::text,pg_catalog.jsonb_build_object('config_key',v_request.config_key,'reason',v_request.reason));
 return pg_catalog.jsonb_build_object('status',p_decision);
end; $$;
revoke all on function public.save_founder_configuration(text,jsonb,uuid,text) from public,anon,authenticated;
revoke all on function public.approve_founder_configuration_request(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.save_founder_configuration(text,jsonb,uuid,text) to service_role;
grant execute on function public.approve_founder_configuration_request(uuid,uuid,text) to service_role;