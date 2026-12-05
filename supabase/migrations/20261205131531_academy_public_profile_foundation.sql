create table if not exists public.academy_public_profile (
  singleton boolean primary key default true check (singleton),
  draft_profile jsonb not null default jsonb_build_object(
    'academyName','Spark Stack Academy',
    'legalName','Spark Stack International Tech Firm',
    'tagline','Learn. Connect. Build. Work. Pay. Launch.',
    'shortDescription','A connected learning ecosystem for learners, educators and institutions.',
    'about','Spark Stack Academy brings learners, educators and institutions into one connected environment for skills development, teaching and measurable progress.',
    'mission','','vision','','history','','supportEmail','','phone','','website','','physicalAddress','',
    'country','Kenya',
    'logoPath','/brand/academy-mark.svg',
    'sealPath','/brand/academy-seal.svg',
    'socialLinks',jsonb_build_array(),
    'visibility',jsonb_build_object(
      'about',true,'mission',true,'vision',true,'history',false,
      'supportEmail',true,'phone',false,'website',true,'physicalAddress',false,'socialLinks',true
    )
  ),
  published_profile jsonb,
  published_at timestamptz,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academy_public_profile_draft_object check (jsonb_typeof(draft_profile) = 'object'),
  constraint academy_public_profile_published_object check (published_profile is null or jsonb_typeof(published_profile) = 'object')
);
alter table public.academy_public_profile enable row level security;
revoke all on table public.academy_public_profile from public, anon, authenticated;
grant all on table public.academy_public_profile to service_role;
comment on table public.academy_public_profile is 'Founder-managed Academy identity. Draft and published profiles are accessed only through protected server routes.';
