// PGlite applies app migrations without the Supabase Storage service. Provide its
// roles, bucket catalog and object RLS surface so SQL policies can be exercised.
export async function installStorageFixture(db) {
  await db.exec(`
    create role service_role;
    create schema storage;
    create table storage.buckets (
      id text primary key, name text not null, public boolean not null,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      bucket_id text not null references storage.buckets(id), name text not null,
      primary key(bucket_id, name)
    );
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
  `);
}
