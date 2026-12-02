-- Spark Stack Academy core relational model.
-- RLS is enabled with no client policies: access is denied until explicit,
-- tested role-, ownership- and tenant-scoped policies are added.
create extension if not exists pgcrypto;
create type public.academy_role as enum ('founder','admin','institution_owner','institution_staff','instructor','student');
create type public.course_status as enum ('draft','submitted','under_review','published','rejected','archived');
create type public.enrollment_status as enum ('pending','active','completed','cancelled','refunded');

create table public.profiles (
 id uuid primary key default gen_random_uuid(),
 firebase_uid text not null unique,
 email text not null,
 full_name text not null default '',
 avatar_url text,
 role public.academy_role not null default 'student',
 account_status text not null default 'pending' check(account_status in ('pending','active','suspended','disabled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.institutions (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 legal_name text,
 registration_number text,
 application_status text not null default 'pending' check(application_status in ('pending','under_review','approved','rejected','suspended')),
 trial_started_at timestamptz,
 trial_ends_at timestamptz,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
create table public.institution_members (
 institution_id uuid not null references public.institutions(id) on delete cascade,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 member_role text not null check(member_role in ('owner','admin','moderator','instructor','staff','student')),
 status text not null default 'active' check(status in ('invited','active','suspended','removed')),
 created_at timestamptz not null default now(),
 primary key(institution_id,profile_id)
);
create table public.courses (
 id uuid primary key default gen_random_uuid(),
 instructor_id uuid not null references public.profiles(id),
 institution_id uuid references public.institutions(id),
 title text not null,
 slug text not null unique,
 description text not null default '',
 level text,
 delivery_mode text check(delivery_mode in ('recorded','hybrid')),
 price_kes numeric(12,2) not null default 0 check(price_kes>=0),
 status public.course_status not null default 'draft',
 published_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.course_modules (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 title text not null,
 position integer not null check(position>=0),
 created_at timestamptz not null default now(),
 unique(course_id,position),
 unique(id,course_id)
);
create table public.course_lessons (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 module_id uuid not null,
 title text not null,
 content_type text not null default 'text',
 content jsonb not null default '{}'::jsonb,
 position integer not null check(position>=0),
 is_preview boolean not null default false,
 created_at timestamptz not null default now(),
 unique(module_id,position),
 foreign key(module_id,course_id) references public.course_modules(id,course_id) on delete cascade
);
create table public.enrollments (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id),
 student_id uuid not null references public.profiles(id),
 institution_id uuid references public.institutions(id),
 status public.enrollment_status not null default 'pending',
 enrolled_at timestamptz,
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 unique(course_id,student_id)
);
create table public.platform_pricing (
 id uuid primary key default gen_random_uuid(),
 pricing_key text not null unique,
 amount_kes numeric(12,2) not null check(amount_kes>=0),
 currency text not null default 'KES' check(currency='KES'),
 updated_by uuid references public.profiles(id),
 updated_at timestamptz not null default now()
);
create table public.payment_transactions (
 id uuid primary key default gen_random_uuid(),
 payer_id uuid not null references public.profiles(id),
 enrollment_id uuid references public.enrollments(id),
 provider text not null default 'mpesa',
 provider_checkout_id text unique,
 provider_receipt text unique,
 amount_kes numeric(12,2) not null check(amount_kes>0),
 status text not null default 'initiated' check(status in ('initiated','pending','succeeded','failed','cancelled','reversed')),
 provider_payload jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.instructor_ledger_entries (
 id uuid primary key default gen_random_uuid(),
 instructor_id uuid not null references public.profiles(id),
 payment_transaction_id uuid not null references public.payment_transactions(id),
 gross_amount_kes numeric(12,2) not null check(gross_amount_kes>=0),
 platform_amount_kes numeric(12,2) not null check(platform_amount_kes>=0),
 instructor_amount_kes numeric(12,2) not null check(instructor_amount_kes>=0),
 created_at timestamptz not null default now(),
 unique(payment_transaction_id),
 check(platform_amount_kes+instructor_amount_kes=gross_amount_kes)
);
create table public.audit_logs (
 id uuid primary key default gen_random_uuid(),
 actor_profile_id uuid references public.profiles(id),
 action text not null,
 resource_type text not null,
 resource_id text,
 metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.institutions enable row level security;
alter table public.institution_members enable row level security;
alter table public.courses enable row level security;
alter table public.course_modules enable row level security;
alter table public.course_lessons enable row level security;
alter table public.enrollments enable row level security;
alter table public.platform_pricing enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.instructor_ledger_entries enable row level security;
alter table public.audit_logs enable row level security;

create index courses_status_published_idx on public.courses(status,published_at desc);
create index courses_instructor_idx on public.courses(instructor_id);
create index course_modules_course_idx on public.course_modules(course_id,position);
create index course_lessons_course_module_idx on public.course_lessons(course_id,module_id,position);
create index enrollments_student_idx on public.enrollments(student_id,status);
create index institution_members_profile_idx on public.institution_members(profile_id,status);
create index payments_payer_status_idx on public.payment_transactions(payer_id,status,created_at desc);
create index audit_logs_resource_idx on public.audit_logs(resource_type,resource_id,created_at desc);
