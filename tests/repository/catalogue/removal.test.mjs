import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';
const { removeCatalogueEntry } = await loadModule('tests/repository/catalogue/removal-modules.ts', 'catalogue-removal');
after(cleanupModules);

const fixture = (code) => fakeSupabase(() => ({ data: code ? { code } : null, status: code ? 400 : 200 })).requests;

test('all removal kinds submit the loaded ID and revision through their scoped RPC', async () => {
  const requests = fixture();
  for (const kind of ['plant_family', 'crop', 'seed_mixture', 'mulch_category', 'cultivar', 'mulch_type'])
    await removeCatalogueEntry(kind, { id: 'entry', version: 4 });
  assert.deepEqual(
    requests.map((request) => request.url.pathname.split('/').at(-1)),
    [
      'delete_plant_family',
      'delete_crop',
      'delete_seed_mixture',
      'delete_mulch_category',
      'delete_cultivar',
      'delete_mulch_type',
    ],
  );
  assert.ok(requests.every((request) => request.body.p_entry_id === 'entry' && request.body.p_expected_version === 4));
});

test('removal errors explain dependency, access and stale-data failures', async () => {
  for (const [kind, message] of [
    ['plant_family', /used by crops/],
    ['crop', /used by cultivars/],
    ['mulch_category', /used by materials/],
  ]) {
    fixture('23503');
    await assert.rejects(removeCatalogueEntry(kind, { id: 'entry', version: 1 }), message);
  }
  for (const [code, message] of [
    ['42501', /Only catalogue administrators/],
    ['40001', /changed|removed/],
  ]) {
    fixture(code);
    await assert.rejects(removeCatalogueEntry('seed_mixture', { id: 'entry', version: 1 }), message);
  }
});

test('cultivar removal passes the selected ID and revision and explains dependency and permission errors', async () => {
  const { requests } = fakeSupabase(() => ({ data: null }));
  await removeCatalogueEntry('cultivar', { id: 'datterini', version: 4 });
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/delete_cultivar');
  assert.deepEqual(requests[0].body, { p_entry_id: 'datterini', p_expected_version: 4 });
  for (const [code, message] of [
    ['23503', /living mulch type/],
    ['42501', /Only catalogue administrators/],
    ['40001', /Someone changed this\. Reload and try again\./],
  ]) {
    fakeSupabase(() => ({ data: { code }, status: 400 }));
    await assert.rejects(removeCatalogueEntry('cultivar', { id: 'datterini', version: 4 }), message);
  }
});
