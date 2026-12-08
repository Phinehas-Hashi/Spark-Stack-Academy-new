create schema if not exists private;

create table if not exists private.release_cleanup_archive (
  archive_id bigint generated always as identity primary key,
  batch_id uuid not null,
  source_schema text not null,
  source_table text not null,
  source_record_id text,
  record_data jsonb not null,
  archived_at timestamptz not null default now(),
  archive_reason text not null
);

create index if not exists release_cleanup_archive_batch_idx
  on private.release_cleanup_archive(batch_id);
create index if not exists release_cleanup_archive_source_idx
  on private.release_cleanup_archive(source_table, source_record_id);

revoke all on table private.release_cleanup_archive from public, anon, authenticated;
grant select, insert on table private.release_cleanup_archive to service_role;
grant usage, select on sequence private.release_cleanup_archive_archive_id_seq to service_role;

comment on table private.release_cleanup_archive is
  'Restricted in-database archive for Founder-approved v1.0.0 course/test-data cleanup. Not exposed to client roles.';
