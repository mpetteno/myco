import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';
const repo = await loadModule('tests/support/modules/reference.ts', 'reference-repository');
after(cleanupModules);

test('the reference read answers its rows and leaves the administrator flag to its own read', async () => {
  const { requests } = fakeSupabase(() => ({ data: [] }));
  const data = await repo.loadReferenceTables();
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
        ? Array.from({ length: 1000 }, (_, i) => windowRow(`window-${i}`))
        : [windowRow('last-window')]
      : [],
  }));
  const result = await repo.loadReferenceTables();
  assert.equal(result.calendar_windows.length, 1001);
  const pages = requests.filter((r) => r.url.pathname.endsWith('calendar_windows'));
  assert.equal(pages.length, 2);
  assert.equal(pages[1].url.searchParams.get('offset'), '1000');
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
  const { requests } = fakeSupabase(() => ({ data: { version: 5, crop_version: 5, rows: [] } }));
  const written = await repo.saveCropEditor(
    { cropId: 'crop', entryVersion: 4, cropVersion: 4 },
    { draft, initialDraft: initial },
    { requestId: 'request' },
  );
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_crop');
  assert.equal(requests[0].body.p_expected_version, 4);
  assert.equal(requests[0].body.p_expected_crop_version, 4);
  assert.equal(requests[0].body.p_details.name, 'Renamed');
  assert.equal(requests[0].body.p_details.plant_spacing_cm, null);
  assert.equal(requests[0].body.p_details.living_mulch_enabled, false);
  assert.deepEqual(requests[0].body.p_changes, []);
  assert.equal(requests[0].body.p_request_id, 'request');
  assert.deepEqual({ ...written, rows: [...written.rows] }, { version: 5, cropVersion: 5, rows: [] });
  assert.equal('p_set_photo' in requests[0].body, false, 'saving without a photo choice leaves the stored photo alone');
  fakeSupabase(() => ({ data: { code: '40001' }, status: 409 }));
  await assert.rejects(
    repo.saveCropEditor(
      { cropId: 'crop', entryVersion: 4, cropVersion: 4 },
      { draft, initialDraft: initial },
      { requestId: 'request' },
    ),
    /changed/,
  );
  fakeSupabase(() => ({ data: { code: '42501' }, status: 403 }));
  await assert.rejects(
    repo.saveCropEditor(
      { cropId: 'crop', entryVersion: 4, cropVersion: 4 },
      { draft, initialDraft: initial },
      { requestId: 'request' },
    ),
    /Only catalogue administrators/,
  );
});

test('the family form submits the family and its care in one RPC, under its request', async () => {
  const family = { id: 'family', name: 'Family', notes: '', plantSpacingCm: null, rowSpacingCm: null, version: 3 };
  const change = { id: 'rule', version: 1, details: { name: 'Hoe' }, remove: false };
  const saved = { ...family, plant_spacing_cm: 30, row_spacing_cm: null, green_manure_note: true, version: 5 };
  const answer = { family: saved, rows: [null] };
  const { requests } = fakeSupabase(() => ({ data: answer }));
  const written = await repo.saveFamilyEditor(
    { ...family, name: ' Renamed ', plantSpacingCm: 30, greenManureNote: true },
    family,
    [{ key: 'row', change }],
    'request',
  );
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_family');
  assert.deepEqual(requests[0].body, {
    p_family_id: 'family',
    p_expected_version: 3,
    p_details: { name: 'Renamed', notes: '', plant_spacing_cm: 30, row_spacing_cm: null, green_manure_note: true },
    p_changes: [change],
    p_request_id: 'request',
  });
  assert.deepEqual(
    [written.family.version, written.family.plantSpacingCm, written.family.greenManureNote, [...written.rows]],
    [5, 30, true, [['row', null]]],
  );
});

test('the reference read asks for no crops, families or cultivars: the plant catalogue reads those', async () => {
  const { requests } = fakeSupabase(() => ({ data: [] }));
  await repo.loadReferenceTables();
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
      'base_compost_kg',
      'base_manure_kg',
      'base_pellets_g',
      'succession_days',
      'succession_turns',
      'feed_in_planting_hole',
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
      repo.loadReferenceTables(),
      (error) => error.name === 'DataError' && error.message.includes(column),
      table,
    );
    // The same row with a value its column accepts is read.
    fakeSupabase(({ url }) => ({
      data: url.pathname.endsWith(table)
        ? [{ ...rows[table][0], [column]: table === 'calendar_windows' ? 3 : 'low' }]
        : [],
    }));
    assert.equal((await repo.loadReferenceTables())[table].length, 1, table);
  }
});
