/*
 * The migration runner's decisions and its way of applying one file. Applying runs against
 * PGlite through the one method the runner uses, `query`; the deploy is then not the first
 * time this code meets a database.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

import { applyMigration, compare, ownsTransaction } from '../../../scripts/db/migration-runs.mjs';

const file = (version, sql = 'select 1;', checksum = `sum-${version}`) => ({
  version,
  name: `${version}_step.sql`,
  sql,
  checksum,
});

const history = (...rows) => new Map(rows.map((row) => [row.version, row]));

test('a file not in the history is pending', () => {
  const state = compare([file('202601010000'), file('202601020000')], history(file('202601010000')));
  assert.deepEqual(
    state.pending.map((item) => item.version),
    ['202601020000'],
  );
  assert.equal(state.latest, '202601010000');
});

test('a file whose checksum differs from the recorded one is changed', () => {
  const state = compare([file('202601010000', 'select 2;', 'new-sum')], history(file('202601010000')));
  assert.deepEqual(
    state.changed.map((item) => item.version),
    ['202601010000'],
  );
  assert.deepEqual(state.pending, []);
});

test('a recorded version with no file is unknown', () => {
  const state = compare([file('202601010000')], history(file('202601010000'), file('202601020000')));
  assert.deepEqual(
    state.unknown.map((row) => row.version),
    ['202601020000'],
  );
});

test('a file that starts with begin manages its own transaction', () => {
  assert.equal(ownsTransaction('-- note\nBEGIN;\ncreate table a();\ncommit;'), true);
  assert.equal(ownsTransaction('create table a();\ndo $$ begin perform 1; end $$;'), false);
});

test(
  'the transaction check finds statements that open or end a transaction, not function bodies, comments or text',
  { todo: 'red: the runner applies each file in one transaction with its history row (Stage 4)' },
  async () => {
    const { transactionStatement } = await import('../../../scripts/db/migration-runs.mjs');
    assert.equal(transactionStatement('-- note\nBEGIN;\ncreate table a();\ncommit;'), 'BEGIN');
    assert.equal(transactionStatement('create table a();\ncommit;'), 'commit');
    assert.equal(transactionStatement('create table a();\nend;'), 'end');
    assert.equal(transactionStatement('start   transaction;'), 'start transaction');
    assert.equal(transactionStatement('create table a();\nsavepoint one;'), 'savepoint one');
    assert.equal(
      transactionStatement(
        'create function f() returns void language plpgsql as $$\nbegin\n  perform 1;\nend;\n$$;\n' +
          'do $body$ begin commit; end $body$;\n-- commit;\n/* rollback; */\n' +
          'select \'begin;\', "end;";\ncreate table endings(id int);',
      ),
      null,
    );
  },
);

test(
  'the runner names each file that opens or ends its own transaction',
  { todo: 'red: the runner applies each file in one transaction with its history row (Stage 4)' },
  async () => {
    const { transactionProblems } = await import('../../../scripts/db/migration-runs.mjs');
    assert.deepEqual(
      transactionProblems([
        { name: '202601010000_first.sql', sql: 'begin;\nselect 1;\ncommit;' },
        { name: '202601020000_second.sql', sql: 'select 1;' },
      ]),
      [
        '202601010000_first.sql opens or ends its own transaction (begin). The runner applies each file in one transaction with its history row: remove it.',
      ],
    );
  },
);

// An empty database with the runner's history table, closed after the test, and the
// runner's client for it: `query` is the one method the runner uses.
async function historyDatabase(t) {
  const database = new PGlite();
  t.after(() => database.close());
  await database.exec(`create schema myco_meta;
    create table myco_meta.schema_migrations (
      version text primary key, name text not null, checksum text not null,
      applied_at timestamptz not null default now());`);
  const client = {
    query: (statement) =>
      typeof statement === 'string' ? database.exec(statement) : database.query(statement.text, statement.values),
  };
  const read = async (sql, values) => (await database.query(sql, values)).rows;
  return {
    client,
    recorded: async () =>
      (await read('select version from myco_meta.schema_migrations order by version')).map((row) => row.version),
    tableExists: async (name) => (await read('select to_regclass($1) is not null as present', [name]))[0].present,
  };
}

test('an applied file is recorded with its checksum', async (t) => {
  const { client, recorded, tableExists } = await historyDatabase(t);
  await applyMigration(client, file('202601010000', 'create table public.plants(id int);'));
  assert.equal(await tableExists('public.plants'), true);
  assert.deepEqual(await recorded(), ['202601010000']);
});

test('a failing file is rolled back and not recorded', async (t) => {
  const { client, recorded, tableExists } = await historyDatabase(t);
  const failing = file('202601010000', 'create table public.plants(id int);\nselect 1/0;');
  await assert.rejects(applyMigration(client, failing), /division by zero/);
  assert.equal(await tableExists('public.plants'), false);
  assert.deepEqual(await recorded(), []);
});

test('a failing file with its own transaction is rolled back and not recorded', async (t) => {
  const { client, recorded, tableExists } = await historyDatabase(t);
  const failing = file('202601010000', 'begin;\ncreate table public.plants(id int);\nselect 1/0;\ncommit;');
  await assert.rejects(applyMigration(client, failing), /division by zero/);
  assert.equal(await tableExists('public.plants'), false);
  assert.deepEqual(await recorded(), []);
});

test(
  'a file with its own transaction is refused before anything in it runs',
  { todo: 'red: the runner applies each file in one transaction with its history row (Stage 4)' },
  async (t) => {
    const { client, recorded, tableExists } = await historyDatabase(t);
    const owning = file('202601010000', 'begin;\ncreate table public.plants(id int);\ncommit;');
    await assert.rejects(applyMigration(client, owning), /opens or ends its own transaction \(begin\)/);
    assert.equal(await tableExists('public.plants'), false);
    assert.deepEqual(await recorded(), []);
  },
);

test('a file whose history row cannot be written is rolled back', async (t) => {
  const { client, recorded, tableExists } = await historyDatabase(t);
  await applyMigration(client, file('202601010000'));
  const again = file('202601010000', 'create table public.plants(id int);');
  await assert.rejects(applyMigration(client, again), /duplicate key/);
  assert.equal(await tableExists('public.plants'), false);
  assert.deepEqual(await recorded(), ['202601010000']);
});
