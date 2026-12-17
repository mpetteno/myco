import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';
const repo = await loadModule('tests/support/modules/reference.ts', 'reference-repository');
after(cleanupModules);

test('the reference read answers its rows and leaves the administrator flag to its own read', async () => {
  const { requests } = fakeSupabase(() => ({ data: [] }));
  const data = await repo.loadReferenceData();
  assert.equal('isAdmin' in data, false);
  assert.deepEqual(data.plant_guidance, []);
  assert.ok(!requests.some((r) => r.url.pathname.endsWith('catalogue_administrators')));
});

// A calendar window as the database sends it.
const windowRow = (id) => ({ id, version: 1, calendar_entry_id: 'entry', start_month: 3, end_month: 4 });

test('reference guidance loads all pages with a stable order', async () => {
  const { requests } = fakeSupabase(({ url }) => ({
    data: url.pathname.endsWith('calendar_windows')
      ? url.searchParams.get('offset') === '0'
        ? Array.from({ length: 200 }, (_, i) => windowRow(`window-${i}`))
        : [windowRow('last-window')]
      : [],
  }));
  const result = await repo.loadReferenceData();
  assert.equal(result.calendar_windows.length, 201);
  const pages = requests.filter((r) => r.url.pathname.endsWith('calendar_windows'));
  assert.equal(pages.length, 2);
  assert.equal(pages[1].url.searchParams.get('offset'), '200');
  assert.equal(pages[0].url.searchParams.get('order'), 'created_at.asc,id.asc');
});

test('entry edits condition on revision and explain refusals', async () => {
  const { requests } = fakeSupabase(() => ({ data: { id: 'saved', version: 4 } }));
  await repo.saveReference('plant_cultivars', { name: 'Crimson Sweet' }, { id: 'cultivar', version: 3 });
  assert.equal(requests[0].method, 'PATCH');
  assert.equal(requests[0].url.searchParams.get('version'), 'eq.3');
  assert.deepEqual(requests[0].body, { name: 'Crimson Sweet' });
  fakeSupabase(() => ({ data: [] }));
  await assert.rejects(
    repo.saveReference('mulch_categories', { name: 'Straw' }, { id: 'entry', version: 4 }),
    /changed|access/,
  );
  fakeSupabase(() => ({ data: { code: '42501' }, status: 403 }));
  await assert.rejects(repo.saveReference('mulch_categories', {}), /Only catalogue administrators/);
  fakeSupabase(() => ({ data: { code: '40001' }, status: 409 }));
  await assert.rejects(repo.saveReference('plant_cultivars', {}), /changed/);
});

test('cultivar removal passes the selected ID and revision and explains dependency and permission errors', async () => {
  const { requests } = fakeSupabase(() => ({ data: null }));
  await repo.removeCultivar({ id: 'datterini', version: 4 });
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/delete_cultivar');
  assert.deepEqual(requests[0].body, { p_entry_id: 'datterini', p_expected_version: 4 });
  for (const [code, message] of [
    ['23503', /living mulch type/],
    ['42501', /Only catalogue administrators/],
    ['40001', /Someone changed this\. Reload and try again\./],
  ]) {
    fakeSupabase(() => ({ data: { code }, status: 400 }));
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
  const { requests } = fakeSupabase(() => ({ data: null }));
  await repo.saveCropEditor({ cropId: 'crop', version: 4, cropVersion: 4 }, { draft, initial });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_crop');
  assert.equal(requests[0].body.p_expected_version, 4);
  assert.equal(requests[0].body.p_expected_crop_version, 4);
  assert.equal(requests[0].body.p_details.name, 'Renamed');
  assert.equal(requests[0].body.p_details.plant_spacing_cm, null);
  assert.equal(requests[0].body.p_details.living_mulch_enabled, false);
  assert.deepEqual(requests[0].body.p_changes, []);
  assert.equal('p_set_photo' in requests[0].body, false, 'saving without a photo choice leaves the stored photo alone');
  fakeSupabase(() => ({ data: { code: '40001' }, status: 409 }));
  await assert.rejects(
    repo.saveCropEditor({ cropId: 'crop', version: 4, cropVersion: 4 }, { draft, initial }),
    /changed/,
  );
  fakeSupabase(() => ({ data: { code: '42501' }, status: 403 }));
  await assert.rejects(
    repo.saveCropEditor({ cropId: 'crop', version: 4, cropVersion: 4 }, { draft, initial }),
    /Only catalogue administrators/,
  );
});

test('the reference read asks for no crops, families or varieties: the plant catalogue reads those', async () => {
  const { requests } = fakeSupabase(() => ({ data: [] }));
  await repo.loadReferenceData();
  const tables = new Set(requests.map((request) => request.url.pathname.split('/').at(-1)));
  for (const table of ['crops', 'plant_families', 'plant_cultivars']) assert.equal(tables.has(table), false, table);
  assert.ok(tables.has('plant_guidance') && tables.has('calendar_windows'));
});

test('a reference row in a wrong shape fails with its column’s name', async () => {
  const care = Object.fromEntries(
    [
      'sun_requirement',
      'tolerates_shade',
      'rotation_years',
      'feed_in_planting_hole',
      'monthly_feed',
      'reduce_water_before_harvest',
      'stop_water_before_harvest',
      'watering_notes',
      'seedbed_transplant_min_days',
      'seedbed_transplant_max_days',
      'seedbed_survival_percent',
      'preparation_category_id',
    ].map((column) => [column, null]),
  );
  const rows = {
    calendar_windows: [{ ...windowRow('w'), start_month: 'March' }],
    plant_guidance: [{ id: 'g', version: 1, crop_id: 'crop', cultivar_id: null, ...care, organic_feed_level: 'lots' }],
  };
  for (const [table, column] of [
    ['calendar_windows', 'start_month'],
    ['plant_guidance', 'organic_feed_level'],
  ]) {
    fakeSupabase(({ url }) => ({ data: url.pathname.endsWith(table) ? rows[table] : [] }));
    await assert.rejects(
      repo.loadReferenceData(),
      (error) => error.name === 'DataError' && error.message.includes(column),
      table,
    );
    // The same row with a value its column accepts is read.
    fakeSupabase(({ url }) => ({
      data: url.pathname.endsWith(table)
        ? [{ ...rows[table][0], [column]: table === 'calendar_windows' ? 3 : 'low' }]
        : [],
    }));
    assert.equal((await repo.loadReferenceData())[table].length, 1, table);
  }
});
