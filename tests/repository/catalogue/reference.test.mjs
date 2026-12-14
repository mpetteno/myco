import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { createClient } from '@supabase/supabase-js';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
const repo = await loadModule('tests/support/modules/reference.ts', 'reference-repository');
after(cleanupModules);

function fixture(handler) {
  const requests = [];
  globalThis.__mycoAuthClient = createClient('https://reference-test.supabase.co', 'fixture', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const request = { url: new URL(input), method: init.method, body: init.body ? JSON.parse(init.body) : null };
        requests.push(request);
        const { data, status = 200 } = handler(request);
        return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
      },
    },
  });
  return requests;
}

test('reference reads remain available to non-admins and role checks are scoped to the signed-in user', async () => {
  const requests = fixture(() => ({ data: [] }));
  const data = await repo.loadReferenceData('reader');
  assert.equal(data.isAdmin, false);
  assert.deepEqual(data.plant_cultivars, []);
  assert.equal(
    requests.find((r) => r.url.pathname.endsWith('catalogue_administrators')).url.searchParams.get('user_id'),
    'eq.reader',
  );
});

test('reference guidance loads all pages with a stable order', async () => {
  const requests = fixture(({ url }) => ({
    data: url.pathname.endsWith('calendar_windows')
      ? url.searchParams.get('offset') === '0'
        ? Array.from({ length: 200 }, (_, i) => ({ id: `window-${i}` }))
        : [{ id: 'last-window' }]
      : [],
  }));
  const result = await repo.loadReferenceData('reader');
  assert.equal(result.calendar_windows.length, 201);
  const pages = requests.filter((r) => r.url.pathname.endsWith('calendar_windows'));
  assert.equal(pages.length, 2);
  assert.equal(pages[1].url.searchParams.get('offset'), '200');
  assert.equal(pages[0].url.searchParams.get('order'), 'created_at.asc,id.asc');
});

test('ordinary entry edits condition on revision and calendar edits send all windows atomically', async () => {
  const requests = fixture(() => ({ data: { id: 'saved' } }));
  await repo.saveReference('plant_cultivars', { name: 'Crimson Sweet' }, { id: 'cultivar', version: 3 });
  assert.equal(requests[0].method, 'PATCH');
  assert.equal(requests[0].url.searchParams.get('version'), 'eq.3');
  assert.deepEqual(requests[0].body, { name: 'Crimson Sweet' });
  const windows = [
    { start_month: 2, end_month: 3 },
    { start_month: 10, end_month: 1 },
  ];
  await repo.saveReference('plant_calendar_entries', { activity: 'harvest' }, { id: 'entry', version: 4 }, windows);
  assert.equal(requests[1].url.pathname, '/rest/v1/rpc/save_calendar_entry');
  assert.deepEqual(requests[1].body, {
    p_entry_id: 'entry',
    p_expected_version: 4,
    p_details: { activity: 'harvest' },
    p_windows: windows,
  });
  fixture(() => ({ data: [] }));
  await assert.rejects(
    repo.saveReference('plant_guidance', { monthly_feed: false }, { id: 'entry', version: 4 }),
    /changed|access/,
  );
  fixture(() => ({ data: { code: '42501' }, status: 403 }));
  await assert.rejects(repo.saveReference('plant_depths', {}), /Only catalogue administrators/);
  fixture(() => ({ data: { code: '40001' }, status: 409 }));
  await assert.rejects(repo.saveReference('plant_calendar_entries', {}), /changed/);
});

test('cultivar removal passes the selected ID and revision and explains dependency and permission errors', async () => {
  const requests = fixture(() => ({ data: null }));
  await repo.removeCultivar({ id: 'datterini', version: 4 });
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/remove_cultivar');
  assert.deepEqual(requests[0].body, { p_entry_id: 'datterini', p_expected_version: 4 });
  for (const [code, message] of [
    ['23503', /living mulch type/],
    ['42501', /Only catalogue administrators/],
    ['40001', /changed or was already removed/],
  ]) {
    fixture(() => ({ data: { code }, status: 400 }));
    await assert.rejects(repo.removeCultivar({ id: 'datterini', version: 4 }), message);
  }
});

test('the crop editor submits a single RPC for the complete draft and preserves permission/stale errors', async () => {
  const initial = {
    details: {
      name: 'Crop',
      notes: '',
      plant_spacing_cm: '',
      row_spacing_cm: '',
      border_distance_cm: '15',
      living_mulch_enabled: 'false',
      family_id: 'family',
      scientific_name: '',
    },
    rows: [],
  };
  const draft = structuredClone(initial);
  draft.details.name = 'Renamed';
  const requests = fixture(() => ({ data: null }));
  await repo.saveCropEditor({ cropId: 'crop', version: 4, cropVersion: 4 }, { draft, initial });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_crop');
  assert.equal(requests[0].body.p_expected_version, 4);
  assert.equal(requests[0].body.p_expected_plant_type_version, 4);
  assert.equal(requests[0].body.p_details.name, 'Renamed');
  assert.equal(requests[0].body.p_details.plant_spacing_cm, null);
  assert.equal(requests[0].body.p_details.living_mulch_enabled, false);
  assert.deepEqual(requests[0].body.p_changes, []);
  assert.equal('p_set_photo' in requests[0].body, false, 'saving without a photo choice leaves the stored photo alone');
  fixture(() => ({ data: { code: '40001' }, status: 409 }));
  await assert.rejects(
    repo.saveCropEditor({ cropId: 'crop', version: 4, cropVersion: 4 }, { draft, initial }),
    /changed/,
  );
  fixture(() => ({ data: { code: '42501' }, status: 403 }));
  await assert.rejects(
    repo.saveCropEditor({ cropId: 'crop', version: 4, cropVersion: 4 }, { draft, initial }),
    /Only catalogue administrators/,
  );
});
