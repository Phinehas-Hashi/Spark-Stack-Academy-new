-- Private evidence storage for the manual-only customer refund workflow.
-- All uploads, downloads and deletions are performed server-side after role checks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-refund-evidence',
  'payment-refund-evidence',
  false,
  5242880,
  array['image/jpeg','image/png','application/pdf']::text[]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','application/pdf']::text[];

-- Do not add anon/authenticated object policies for this bucket. Its private
-- objects are accessed only through service-role routes after application checks.
-- Existing grants and policies for other storage buckets remain untouched.
