alter table public.courses
  add column if not exists cover_image_url text;

comment on column public.courses.cover_image_url is
  'Public course cover image URL used by the Academy course catalogue and course detail page.';
