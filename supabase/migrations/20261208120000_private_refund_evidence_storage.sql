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

-- Do not grant anon/authenticated direct object access. Server routes use service_role
-- only after verifying the student or founder session and the refund record.
revoke all on storage.objects from anon, authenticated;
