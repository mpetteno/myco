/*
 * Builds a test database the way a fresh environment is built: the Supabase
 * stand-in (supabase-stand-in.sql), then every migration in order, applied and
 * recorded by the migration runner's own code. Every database test starts here,
 * so they all run against the schema that is deployed.
 *
 * `npm test` builds that database once per run (global-setup.mjs) and each file
 * opens a copy of it; a file run on its own builds it itself.
 */

import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

import { PGlite } from '@electric-sql/pglite';

import { HISTORY_TABLE, applyMigration, migrationFile } from '../../scripts/db/migration-runs.mjs';

/** The environment variable that names the dump global-setup.mjs wrote for this run. */
export const MIGRATED_DATABASE_DUMP = 'MYCO_TEST_MIGRATED_DATABASE';

let sources, dump;

async function schemaSources() {
  const names = (await readdir('db/migrations')).filter((name) => name.endsWith('.sql')).sort();
  return {
    standIn: await readFile('tests/support/supabase-stand-in.sql', 'utf8'),
    migrations: await Promise.all(
      names.map(async (name) => migrationFile(name, await readFile(`db/migrations/${name}`, 'utf8'))),
    ),
  };
}

/**
 * Creates a database. `users` and `unconfirmedUsers` map user ids to email
 * addresses: accounts that confirmed their address and accounts that did not.
 * The session starts as the superuser: call `db.as(userId)` to act as one of the
 * users through the same role and claim PostgREST sets.
 */
export async function createDatabase({ users = {}, unconfirmedUsers = {} } = {}) {
  const path = process.env[MIGRATED_DATABASE_DUMP];
  if (path) dump ??= readFile(path).then((bytes) => new Blob([bytes]));
  const db = path ? withSession(await PGlite.create({ loadDataDir: await dump })) : await migratedDatabase();
  const accounts = [
    [users, new Date()],
    [unconfirmedUsers, null],
  ];
  for (const [group, confirmedAt] of accounts) {
    for (const [id, email] of Object.entries(group)) {
      await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)', [id, email, confirmedAt]);
    }
  }
  return db;
}

/**
 * A new database with the Supabase stand-in and every migration applied.
 * `platform` is SQL run between the two, for a test of what a hosting
 * platform adds to the stand-in.
 */
export async function migratedDatabase({ platform } = {}) {
  const db = new PGlite();
  sources ??= schemaSources();
  const { standIn, migrations } = await sources;
  await db.exec(standIn);
  if (platform) await db.exec(platform);
  // The runner's one method: a text runs as a script, a { text, values } as a query.
  const runner = {
    query: (statement) =>
      typeof statement === 'string' ? db.exec(statement) : db.query(statement.text, statement.values),
  };
  await runner.query(HISTORY_TABLE);
  for (const file of migrations) await applyMigration(runner, file);
  return withSession(db);
}

/**
 * Builds a database once with `build`, which returns `{ db, ...values }`, and gives
 * each call its own copy of that database with a copy of the values. A copy is opened
 * from a dump kept in this process, so it cannot go stale. Settings of the build's
 * session (`db.as`) are not copied: each copy starts as the superuser.
 */
export function databaseCopies(build) {
  let template;
  return async () => {
    template ??= build().then(async ({ db, ...values }) => {
      const dump = await db.dumpDataDir('none');
      await db.close();
      return { dump, values };
    });
    const { dump, values } = await template;
    return { db: withSession(await PGlite.create({ loadDataDir: dump })), ...structuredClone(values) };
  };
}

/** Fails unless `promise` rejects with the SQL error `code`; reports the code and message it got instead. */
export async function rejectsWith(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected SQL error ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

// Gives a database `as(userId, role)`, which chooses who its session acts as. A user
// id alone is a signed-in user. No user and no role is the superuser. A role with no
// user is that role without an account: `anon` for a visitor, `service_role` for an
// Edge Function.
function withSession(db) {
  db.as = async (userId, role = userId ? 'authenticated' : null) => {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId ?? '']);
    if (role) await db.exec(`set role ${role}`);
  };
  return db;
}
