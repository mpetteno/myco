/*
 * call and readOne, two of the shared database helpers: a database function is run by name with
 * its arguments, a single row is read, and every failure comes back as the app's error.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const todo = { todo: 'red: call and readOne (Stage 5)' };
let loaded;
const helpers = () => (loaded ??= loadModule('src/shared/supabase/database.ts', 'call'));
after(cleanupModules);

test('a function is called by name with its arguments and answers its data', todo, async () => {
  const { call } = await helpers();
  const { requests } = fakeSupabase([{ data: true }]);
  assert.equal(await call('catalogue_import_enabled'), true);
  assert.equal(requests[0].method, 'POST');
  assert.ok(requests[0].url.pathname.endsWith('/rpc/catalogue_import_enabled'));
  const next = fakeSupabase([{ data: { id: 'garden-a' } }]);
  await call('save_garden_name', { p_garden_id: 'garden-a', p_expected_version: 2, p_name: 'Plot' });
  assert.deepEqual(next.requests[0].body, { p_garden_id: 'garden-a', p_expected_version: 2, p_name: 'Plot' });
});

test('a call for one row asks for one row', todo, async () => {
  const { call } = await helpers();
  const { requests } = fakeSupabase([{ data: { id: 'record-a' } }]);
  assert.deepEqual(await call('save_garden_record', { p_garden_id: 'garden-a' }, { oneRow: true }), {
    id: 'record-a',
  });
  assert.equal(requests[0].accept, 'application/vnd.pgrst.object+json');
});

test('a refused call is the app error: its kind, its code name and the words of the caller', todo, async () => {
  const { call } = await helpers();
  fakeSupabase([{ data: { code: '40001', message: 'changed' }, status: 409 }]);
  await assert.rejects(
    call('save_garden_name', { p_garden_id: 'garden-a' }, { texts: { 40001: 'editor.gardenConflict' } }),
    (error) =>
      error.name === 'DataError' &&
      error.kind === 'conflict' &&
      error.refusal === 'rowChanged' &&
      error.messageKey === 'editor.gardenConflict',
  );
});

test('a call that gets no answer is offline, and is made once', todo, async () => {
  const { call } = await helpers();
  const { requests } = fakeSupabase(() => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(call('export_catalogue'), (error) => error.name === 'DataError' && error.kind === 'offline');
  assert.equal(requests.length, 1);
});

test('one row is read; no row is gone, in the words of the caller', todo, async () => {
  const { readOne } = await helpers();
  const { client } = fakeSupabase([{ data: [{ id: 'garden-a' }] }, { data: [] }]);
  const read = () =>
    readOne(client.from('gardens').select('id').eq('id', 'garden-a').maybeSingle(), { gone: 'editor.gardenGone' });
  assert.deepEqual(await read(), { id: 'garden-a' });
  await assert.rejects(
    read(),
    (error) => error.name === 'DataError' && error.kind === 'gone' && error.messageKey === 'editor.gardenGone',
  );
});

test('a read that gets no answer is offline, and is asked once', todo, async () => {
  const { readOne } = await helpers();
  const { client, requests } = fakeSupabase(() => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(
    readOne(client.from('gardens').select('id').eq('id', 'garden-a').maybeSingle()),
    (error) => error.name === 'DataError' && error.kind === 'offline',
  );
  assert.equal(requests.length, 1);
});
