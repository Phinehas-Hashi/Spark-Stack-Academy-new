-- The Academy has one founder account. This protects first-time founder bootstrap from races.
create unique index if not exists profiles_single_founder_uidx
  on public.profiles (role)
  where role = 'founder';
