/*
 * Provider-neutral migration runner for db/migrations.
 *
 *   node scripts/db/migrate.mjs status [--strict]   (--strict: exit 1 unless up to date with no warnings)
 *   node scripts/db/migrate.mjs up [--dry-run]
 *   node scripts/db/migrate.mjs setting <key> <json-value>
 *
 * Target: MYCO_DATABASE_URL + MYCO_PLATFORM (supabase | postgres). Without
 * MYCO_DATABASE_URL the local Supabase stack from `npm run db:start` is used.
 * A project-specific variable keeps a DATABASE_URL exported for another project
 * from being picked up by mistake.
 */

import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';

import pg from 'pg';

const root = new URL('../../', import.meta.url);
const migrationsDirectory = new URL('db/migrations/', root);
const platformShim = new URL('db/platform/postgres.sql', root);
const localDatabaseUrl = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const platforms = ['supabase', 'postgres'];

// Any fixed bigint works; it only has to be the same for every runner.
const advisoryLockKey = 4_271_830_511;
const fileName = /^(\d{12})_([a-z0-9_]+)\.sql$/;

function fail(message) {
  console.error(`migrate: ${message}`);
  process.exit(1);
}

// In GitHub Actions, warnings become annotations on the run summary.
function warn(message) {
  console.warn(process.env.GITHUB_ACTIONS === 'true' ? `::warning::${message}` : `Warning: ${message}`);
}

function target() {
  const configuredUrl = process.env.MYCO_DATABASE_URL?.trim();
  const platform = process.env.MYCO_PLATFORM?.trim() || (configuredUrl ? '' : 'supabase');
  if (!platforms.includes(platform)) {
    fail('Set MYCO_PLATFORM to "supabase" or "postgres" when MYCO_DATABASE_URL is set.');
  }
  const url = configuredUrl || localDatabaseUrl;
  const parsed = new URL(url);
  return { url, platform, label: `${parsed.hostname}:${parsed.port || 5432}${parsed.pathname} (${platform})` };
}

async function migrationFiles() {
  const files = [];
  for (const name of (await readdir(migrationsDirectory)).sort()) {
    if (!name.endsWith('.sql')) continue;
    const match = fileName.exec(name);
    if (!match) fail(`Unexpected migration file name: ${name}. Use npm run db:new <name>.`);
    const sql = await readFile(new URL(name, migrationsDirectory), 'utf8');
    files.push({ version: match[1], name, sql, checksum: createHash('sha256').update(sql).digest('hex') });
  }
  const versions = new Set();
  for (const file of files) {
    if (versions.has(file.version)) fail(`Two migration files use version ${file.version}.`);
    versions.add(file.version);
  }
  return files;
}

async function connect({ url }) {
  const client = new pg.Client({ connectionString: url, application_name: 'myco-migrate' });
  await client.connect();
  return client;
}

// Refuse the shim on Supabase (it would replace auth.uid()) and refuse a plain
// database when Supabase was requested (auth and storage would be missing).
async function checkPlatform(client, platform) {
  const {
    rows: [row],
  } = await client.query(`select
    exists (select 1 from pg_catalog.pg_roles where rolname = 'supabase_admin') as supabase,
    to_regclass('auth.users') is not null as has_auth`);
  if (platform === 'postgres' && row.supabase) {
    fail('This is a Supabase database. Use MYCO_PLATFORM=supabase.');
  }
  if (platform === 'supabase' && !row.supabase) {
    fail('This is not a Supabase database. Use MYCO_PLATFORM=postgres.');
  }
}

async function ensureHistory(client) {
  await client.query(`
    create schema if not exists myco_meta;
    revoke all on schema myco_meta from public;
    create table if not exists myco_meta.schema_migrations (
      version text primary key,
      name text not null,
      checksum text not null,
      applied_at timestamptz not null default now()
    );`);
}

async function applied(client) {
  const { rows } = await client.query(
    'select version, name, checksum from myco_meta.schema_migrations order by version',
  );
  return new Map(rows.map((row) => [row.version, row]));
}

function compare(files, history) {
  const known = new Set(files.map((file) => file.version));
  return {
    pending: files.filter((file) => !history.has(file.version)),
    changed: files.filter((file) => history.has(file.version) && history.get(file.version).checksum !== file.checksum),
    unknown: [...history.values()].filter((row) => !known.has(row.version)),
    latest: [...history.keys()].at(-1),
  };
}

function report({ pending, changed, unknown, latest }, history) {
  console.log(`Applied: ${history.size}${latest ? ` (latest ${latest})` : ''}`);
  for (const file of changed)
    warn(
      `${file.name} changed after it was applied and is not applied again. Recreate this database, or put the change in a new migration (docs/deployment.md).`,
    );
  for (const row of unknown) warn(`Version ${row.version} (${row.name}) is applied but has no file here.`);
  for (const file of pending) {
    const early = latest && file.version < latest ? ' (older than the latest applied version)' : '';
    console.log(`Pending: ${file.name}${early}`);
  }
  if (pending.length === 0) console.log('Pending: none');
}

// Files that manage their own transaction run as written, and their version is
// recorded right after. Other files run in one transaction with the record.
const ownsTransaction = (sql) => /^\s*begin\s*;/im.test(sql);

async function apply(client, file) {
  const record = {
    text: 'insert into myco_meta.schema_migrations(version, name, checksum) values ($1, $2, $3)',
    values: [file.version, file.name, file.checksum],
  };
  try {
    if (ownsTransaction(file.sql)) {
      await client.query(file.sql);
      await client.query(record);
    } else {
      await client.query('begin');
      await client.query(file.sql);
      await client.query(record);
      await client.query('commit');
    }
  } catch (error) {
    await client.query('rollback').catch(() => {});
    fail(`${file.name} failed: ${error.message}${error.position ? ` (position ${error.position})` : ''}`);
  }
}

async function withLock(client, action) {
  await client.query('select pg_advisory_lock($1)', [advisoryLockKey]);
  try {
    return await action();
  } finally {
    await client.query('select pg_advisory_unlock($1)', [advisoryLockKey]);
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!['status', 'up', 'setting'].includes(command)) {
    fail('Usage: migrate.mjs status [--strict] | up [--dry-run] | setting <key> <json-value>');
  }
  const destination = target();
  const files = await migrationFiles();
  const client = await connect(destination);
  try {
    console.log(`Target: ${destination.label}`);
    await checkPlatform(client, destination.platform);
    if (command === 'setting') {
      await saveSetting(client, args);
      return;
    }
    await withLock(client, () =>
      command === 'status' ? showStatus(client, files, args) : migrateUp(client, { files, args, destination }),
    );
  } finally {
    await client.end();
  }
}

// `setting <key> <json-value>`: stores one value in myco_meta.settings.
async function saveSetting(client, [key, raw]) {
  if (!key || raw === undefined) fail('Usage: migrate.mjs setting <key> <json-value>');
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    fail(`The value must be JSON, for example true or "text".`);
  }
  if (!(await client.query("select to_regclass('myco_meta.settings') is not null as present")).rows[0].present) {
    fail('myco_meta.settings does not exist yet. Run migrations first.');
  }
  await client.query(
    `insert into myco_meta.settings(key, value) values ($1, $2)
        on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
  console.log(`Set ${key} = ${JSON.stringify(value)}`);
}

// `status [--strict]`: reports applied, pending and changed files; --strict fails when any is not clean.
async function showStatus(client, files, args) {
  if (
    !(await client.query("select to_regclass('myco_meta.schema_migrations') is not null as present")).rows[0].present
  ) {
    console.log('No migration history yet. Every file is pending:');
    for (const file of files) console.log(`Pending: ${file.name}`);
    if (args.includes('--strict') && files.length > 0) process.exitCode = 1;
    return;
  }
  const history = await applied(client);
  const state = compare(files, history);
  report(state, history);
  if (args.includes('--strict') && state.pending.length + state.changed.length + state.unknown.length > 0) {
    console.error('migrate: the database is not up to date with db/migrations, or has warnings.');
    process.exitCode = 1;
  }
}

// `up [--dry-run]`: applies the pending files in order, each in its own transaction.
async function migrateUp(client, { files, args, destination }) {
  await ensureHistory(client);

  const history = await applied(client);
  const state = compare(files, history);
  report(state, history);
  if (args.includes('--dry-run') || state.pending.length === 0) return;

  if (destination.platform === 'postgres') await client.query(await readFile(platformShim, 'utf8'));
  // Fail fast instead of queueing behind long transactions and blocking the app.
  await client.query(`set lock_timeout = '${process.env.MYCO_LOCK_TIMEOUT || '15s'}'`);
  for (const file of state.pending) {
    const started = Date.now();
    await apply(client, file);
    console.log(`Applied: ${file.name} (${Date.now() - started} ms)`);
  }
  console.log(`Done: ${state.pending.length} migration(s) applied.`);
}

main().catch((error) => fail(error.message));
