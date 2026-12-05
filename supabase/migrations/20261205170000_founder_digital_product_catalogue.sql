create table if not exists public.digital_products (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null check (char_length(description) between 10 and 5000),
  category text not null check (category in ('workbook','study_guide','template','revision_material','educational_resource','other')),
  price_kes integer not null default 0 check (price_kes >= 0),
  currency text not null default 'KES' check (currency = 'KES'),
  storage_path text not null unique,
  file_name text not null,
  file_mime_type text not null check (file_mime_type in (
    'application/pdf',
    'application/epub+zip',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  )),
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 26214400),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint digital_products_published_timestamp check (status <> 'published' or published_at is not null)
);

create index if not exists digital_products_status_created_idx
  on public.digital_products(status, created_at desc);
create index if not exists digital_products_category_idx
  on public.digital_products(category, status);

alter table public.digital_products enable row level security;
revoke all on table public.digital_products from public, anon, authenticated;
grant all on table public.digital_products to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ssa-digital-products',
  'ssa-digital-products',
  false,
  26214400,
  array[
    'application/pdf',
    'application/epub+zip',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

comment on table public.digital_products is
  'Founder-managed downloadable educational products. Product files are held in a private Storage bucket and are never exposed through public URLs.';
