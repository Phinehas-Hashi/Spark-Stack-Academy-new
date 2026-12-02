create table if not exists public.institution_departments (
 id uuid primary key default gen_random_uuid(),
 institution_id uuid not null references public.institutions(id) on delete cascade,
 name text not null,
 code text,
 description text not null default '',
 head_profile_id uuid references public.profiles(id) on delete set null,
 is_active boolean not null default true,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(institution_id,name),
 unique(institution_id,code)
);
alter table public.institution_members add column if not exists department_id uuid references public.institution_departments(id) on delete set null;
create index if not exists institution_departments_org_idx on public.institution_departments(institution_id,is_active,name);
alter table public.institution_departments enable row level security;
