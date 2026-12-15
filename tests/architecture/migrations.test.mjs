/*
 * The migration files follow the runner's naming rule, so a bad name or a reused version fails before merge
 * instead of at the next deploy. See docs/deployment.md, "Migrations".
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { migrationNameProblems } from '../../scripts/db/migration-names.mjs';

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

test(
  'no migration file opens or ends its own transaction',
  { todo: 'red: the runner applies each file in one transaction with its history row (Stage 4)' },
  async () => {
    const { transactionProblems } = await import('../../scripts/db/migration-runs.mjs');
    const files = readdirSync(migrations)
      .filter((name) => name.endsWith('.sql'))
      .sort()
      .map((name) => ({ name, sql: readFileSync(new URL(name, migrations), 'utf8') }));

    assert.deepEqual(transactionProblems(files), []);
  },
);
