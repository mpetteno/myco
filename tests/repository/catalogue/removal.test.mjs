import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { createClient } from '@supabase/supabase-js';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
const { removeCatalogueEntry } = await loadModule('tests/repository/catalogue/removal-modules.ts', 'catalogue-removal');
after(cleanupModules);

function fixture(code) {
  const requests = [];
  globalThis.__mycoAuthClient = createClient('https://test.supabase.co', 'fixture', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        requests.push({ url: new URL(input), body: JSON.parse(init.body) });
        return new Response(JSON.stringify(code ? { code } : null), {
          status: code ? 400 : 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    },
  });
  return requests;
}

test('all removal kinds submit the loaded ID and revision through their scoped RPC', async () => {
  const requests = fixture();
  for (const kind of ['plant_family', 'plant_type', 'seed_mixture', 'mulch_category', 'cultivar', 'mulch_type'])
    await removeCatalogueEntry(kind, { id: 'entry', version: 4 });
  assert.deepEqual(
    requests.map((request) => request.url.pathname.split('/').at(-1)),
    [
      'remove_plant_family',
      'remove_plant_type',
      'remove_seed_mixture',
      'remove_mulch_category',
      'remove_cultivar',
      'remove_mulch_type',
    ],
  );
  assert.ok(requests.every((request) => request.body.p_entry_id === 'entry' && request.body.p_expected_version === 4));
});

test('removal errors explain dependency, access and stale-data failures', async () => {
  for (const [kind, message] of [
    ['plant_family', /used by crops/],
    ['plant_type', /used by cultivars/],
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
