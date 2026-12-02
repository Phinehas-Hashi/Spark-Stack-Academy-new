-- A Firebase identity must map to one Academy profile and one normalized email.
-- Role assignment is never accepted from the public registration client.
create unique index if not exists profiles_email_lower_unique on public.profiles(lower(email));
