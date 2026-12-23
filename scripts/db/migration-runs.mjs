/*
 * What the migration runner decides and does with each file, apart from the command line, so it
 * can be tested: which files are pending, changed or unknown against the recorded history, and
 * how one file is applied and recorded. migrate.mjs connects, reports and exits on failure;
 * tests/support/database.mjs applies the files of the test database with the same code, and
 * tests/unit/shared/migration-runner.test.mjs runs it against PGlite.
 */

import { createHash } from 'node:crypto';

import { MIGRATION_FILE_NAME } from './migration-names.mjs';

/** The runner's history table, created before the first file runs. */
export const HISTORY_TABLE = `
  create schema if not exists myco_meta;
  revoke all on schema myco_meta from public;
  create table if not exists myco_meta.schema_migrations (
    version text primary key,
    name text not null,
    checksum text not null,
    applied_at timestamptz not null default now()
  );`;

/** One file of db/migrations as the runner applies it: its version, name, text and checksum. */
export function migrationFile(name, sql) {
  return {
    version: MIGRATION_FILE_NAME.exec(name)[1],
    name,
    sql,
    checksum: createHash('sha256').update(sql).digest('hex'),
  };
}

/**
 * The files against the history recorded in the database (version to row): files not applied
 * yet, files whose text changed since they were applied, rows with no file, and the latest version.
 */
export function compare(files, history) {
  const known = new Set(files.map((file) => file.version));
  return {
    pending: files.filter((file) => !history.has(file.version)),
    changed: files.filter((file) => history.has(file.version) && history.get(file.version).checksum !== file.checksum),
    unknown: [...history.values()].filter((row) => !known.has(row.version)),
    latest: [...history.keys()].at(-1),
  };
}

/**
 * What keeps the database from being as the files say: the files pending, and those changed since
 * they were applied. A version without a file is not one: re-running an old deploy, to roll the
 * frontend back, meets the migrations that came after it.
 */
export function notAsApplied({ pending, changed }) {
  return [
    ...pending.map((file) => `${file.name} is not applied`),
    ...changed.map((file) => `${file.name} changed after it was applied`),
  ];
}

// Comments, quoted text (an E'' string may escape a quote with a backslash) and dollar-quoted
// bodies, which hold no statement of the file itself.
const notStatements =
  /--[^\n]*|\/\*[\s\S]*?\*\/|\b[eE]'(?:[^'\\]|\\[\s\S]|'')*'|'(?:[^']|'')*'|"(?:[^"]|"")*"|\$([A-Za-z_]\w*)?\$[\s\S]*?\$\1\$/g;

// A SQL-standard function body, once text is gone: its last statement ends just before its `end`.
const atomicBodies = /\bbegin\s+atomic\b(?:\s*end\b|[\s\S]*?;\s*end\b)/gi;

// The start of a statement that opens, ends or marks a transaction.
const transactionControl =
  /^(?:begin|start\s+transaction|commit|end|rollback|abort|savepoint|release|prepare\s+transaction)\b/i;

/**
 * The first statement of a file that opens, ends or marks a transaction, with its spacing
 * collapsed, or null. A top-level `end;` is a commit; the `end` that closes a function body
 * (`$$ … $$` or `begin atomic … end`) is not.
 */
export function transactionStatement(sql) {
  const statement = sql
    .replace(notStatements, ' ')
    .replace(atomicBodies, ' ')
    .split(';')
    .map((text) => text.trim().replace(/\s+/g, ' '))
    .find((text) => transactionControl.test(text));
  return statement ?? null;
}

/** What is wrong with these files ({ name, sql }), in the runner's words: each file that controls its own transaction. */
export function transactionProblems(files) {
  return files.flatMap(({ name, sql }) => {
    const statement = transactionStatement(sql);
    return statement === null
      ? []
      : [
          `${name} opens or ends its own transaction (${statement}). The runner applies each file in one transaction with its history row: remove it.`,
        ];
  });
}

/**
 * Runs one file and records its version, both in one transaction: a file is never applied
 * without its record, or recorded without being applied. A file that controls its own
 * transaction is refused before it runs. On failure the transaction is rolled back and the
 * error is thrown. `client` needs only `query(text | { text, values })`.
 */
export async function applyMigration(client, file) {
  const [problem] = transactionProblems([file]);
  if (problem) throw new Error(problem);
  try {
    await client.query('begin');
    await client.query(file.sql);
    await client.query({
      text: 'insert into myco_meta.schema_migrations(version, name, checksum) values ($1, $2, $3)',
      values: [file.version, file.name, file.checksum],
    });
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  }
}
