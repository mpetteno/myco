/*
 * saveRow, one of the shared database helpers and the one way a catalogue row is saved: an update
 * names the loaded id and version, a new row is one insert, and an update that changes no row
 * is a conflict.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const todo = { todo: 'red: saveRow (Stage 5)' };
let loaded;
const helpers = () => (loaded ??= loadModule('src/shared/supabase/database.ts', 'save-row'));
after(cleanupModules);

const columns = 'id,name,version';

test('a loaded row is saved with one PATCH that names its id and version', todo, async () => {
  const { saveRow } = await helpers();
  const { requests } = fakeSupabase([{ data: [{ id: 'family-a', name: 'Alliums', version: 4 }] }]);
  const row = await saveRow('plant_families', columns, {
    values: { name: 'Alliums' },
    loaded: { id: 'family-a', version: 3 },
  });
  assert.deepEqual(row, { id: 'family-a', name: 'Alliums', version: 4 });
  assert.equal(requests.length, 1);
  const [{ method, url, body }] = requests;
  assert.equal(method, 'PATCH');
  assert.ok(url.pathname.endsWith('/plant_families'));
  assert.equal(url.searchParams.get('id'), 'eq.family-a');
  assert.equal(url.searchParams.get('version'), 'eq.3');
  assert.equal(url.searchParams.get('select'), columns);
  assert.deepEqual(body, { name: 'Alliums' });
});

test('an update that no row answers is a conflict, worded by the caller', todo, async () => {
  const { saveRow } = await helpers();
  fakeSupabase([{ data: [] }]);
  await assert.rejects(
    saveRow(
      'plant_families',
      columns,
      { values: { name: 'Alliums' }, loaded: { id: 'family-a', version: 3 } },
      { conflict: 'translation.errorStaleOrAccess' },
    ),
    (error) =>
      error.name === 'DataError' && error.kind === 'conflict' && error.messageKey === 'translation.errorStaleOrAccess',
  );
});

test('without a loaded row the save is one POST', todo, async () => {
  const { saveRow } = await helpers();
  const { requests } = fakeSupabase([{ data: { id: 'family-b', name: 'Brassicas', version: 1 }, status: 201 }]);
  const row = await saveRow('plant_families', columns, { values: { name: 'Brassicas' } });
  assert.deepEqual(row, { id: 'family-b', name: 'Brassicas', version: 1 });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].url.searchParams.get('select'), columns);
  assert.equal(requests[0].url.searchParams.has('id'), false);
  assert.deepEqual(requests[0].body, { name: 'Brassicas' });
});

test('a refused save is the app error of its code, in the words of the caller', todo, async () => {
  const { saveRow } = await helpers();
  fakeSupabase([{ data: { code: '23505', message: 'duplicate key' }, status: 409 }]);
  await assert.rejects(
    saveRow('plant_families', columns, { values: { name: 'Alliums' } }, { 23505: 'translation.errorDuplicate' }),
    (error) =>
      error.name === 'DataError' && error.refusal === 'duplicate' && error.messageKey === 'translation.errorDuplicate',
  );
});
