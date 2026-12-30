/*
 * The migration files follow the runner's rules, so a bad name, a reused version or a file that opens its own
 * transaction fails before merge instead of at the next deploy. See docs/deployment.md, "Migrations".
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { migrationNameProblems } from '../../scripts/db/migration-names.mjs';
import { transactionProblems } from '../../scripts/db/migration-runs.mjs';

const migrations = new URL('../../db/migrations/', import.meta.url);

test('every migration file has a twelve-digit version of its own and a lower-case name', () => {
  const names = readdirSync(migrations)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  assert.deepEqual(migrationNameProblems(names), []);
});

test('the naming rule refuses a short version, an upper-case name and a reused version', () => {
  assert.deepEqual(migrationNameProblems(['20261213001_short.sql', '202612130002_Upper.sql']), [
    'Unexpected migration file name: 20261213001_short.sql. Use npm run db:new <name>.',
    'Unexpected migration file name: 202612130002_Upper.sql. Use npm run db:new <name>.',
  ]);
  assert.deepEqual(migrationNameProblems(['202612130001_first.sql', '202612130001_second.sql']), [
    'Two migration files use version 202612130001.',
  ]);
});

test('no migration file opens or ends its own transaction', () => {
  const files = readdirSync(migrations)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(new URL(name, migrations), 'utf8') }));

  assert.deepEqual(transactionProblems(files), []);
});

const created = /^\s*create (?:or replace )?(?:function|table|view|domain|type) ((?:private|public)\.[a-z_0-9]+)/;
const named = /\b((?:private|public)\.[a-z_0-9]+)/g;

// The names a file uses before the line, or the file, that creates them, as `file:line name`.
function usedBeforeCreated(files) {
  const createdAt = new Map();
  files.forEach(({ sql }, file) =>
    sql.split('\n').forEach((line, index) => {
      const name = created.exec(line)?.[1];
      if (name && !createdAt.has(name)) createdAt.set(name, { file, index });
    }),
  );
  return files.flatMap(({ name: fileName, sql }, file) =>
    sql.split('\n').flatMap((line, index) =>
      line.trimStart().startsWith('--')
        ? []
        : [...line.matchAll(named)]
            .map((match) => match[1])
            .filter((name) => {
              const at = createdAt.get(name);
              return at && (at.file > file || (at.file === file && at.index > index));
            })
            .map((name) => `${fileName}:${index + 1} ${name}`),
    ),
  );
}

test('no migration file names a function, a table, a view or a type created later', () => {
  const files = readdirSync(migrations)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(new URL(name, migrations), 'utf8') }));

  assert.deepEqual(
    usedBeforeCreated(files),
    [],
    'Move the definition before its first use: see docs/database.md, "Migration files".',
  );
});

test('the order rule finds a name used in an earlier file and on an earlier line, and passes comments', () => {
  const first = [
    '-- private.later() is described here',
    'create function private.early() returns integer language sql as $$ select private.later() $$;',
    'create function private.own() returns integer language sql as $$ select private.early() + private.own() $$;',
  ].join('\n');
  const second = [
    'create table public.things (id integer default private.below());',
    'create function private.later() returns integer language sql as $$ select 1 $$;',
    'create function private.below() returns integer language sql as $$ select private.early() $$;',
  ].join('\n');

  assert.deepEqual(
    usedBeforeCreated([
      { name: '1_first.sql', sql: first },
      { name: '2_second.sql', sql: second },
    ]),
    ['1_first.sql:2 private.later', '2_second.sql:1 private.below'],
  );
});

test('no script holds the address of a local database: it asks the stack of the folder it runs in', () => {
  const scripts = new URL('../../scripts/', import.meta.url);
  const holders = readdirSync(scripts, { recursive: true })
    .filter((name) => name.endsWith('.mjs'))
    .filter((name) => /@(127\.0\.0\.1|localhost):\d+/.test(readFileSync(new URL(name, scripts), 'utf8')));
  assert.deepEqual(holders, []);
});
