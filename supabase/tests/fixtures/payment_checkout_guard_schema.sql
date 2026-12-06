-- Minimal isolated PostgreSQL fixture for the two checkout-guard migrations.
-- This is deliberately not the production schema and contains no production data.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end;
$$;

create schema if not exists private;
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  payer_id uuid,
  course_id uuid,
  provider text not null,
  order_type text not null,
  status text not null,
  provider_checkout_id text,
  metadata jsonb not null default '{}'::jsonb
);

-- Preserve two legacy unresolved attempts exactly as production currently has them:
-- both have provider references, so the unreferenced-attempt index must not reject them.
insert into public.payment_transactions
  (id, payer_id, course_id, provider, order_type, status, provider_checkout_id)
values
  ('11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'mpesa', 'course', 'pending', 'legacy-checkout-1'),
  ('22222222-2222-4222-8222-222222222222',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'mpesa', 'course', 'initiated', 'legacy-checkout-2');
