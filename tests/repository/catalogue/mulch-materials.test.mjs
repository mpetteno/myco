import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { cappedTables, fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/support/modules/mulch.ts', 'mulch-repository');
after(cleanupModules);
const row = { id: 'mulch-a', name: 'Straw', notes: 'Dry material', version: 1, category_id: 'organic' };

test('loads global mulch types and only the current account administrator membership', async () => {
  const { requests } = fakeSupabase(({ url }) => ({
    data: url.pathname.endsWith('mulch_types')
      ? [row]
      : url.pathname.endsWith('catalogue_administrators')
        ? [{ user_id: 'admin-a' }]
        : [],
  }));
  const loaded = await repository.loadMulchCatalogue('admin-a');
  assert.equal(loaded.isAdmin, true);
  const { category_id: categoryId, ...fields } = row;
  assert.deepEqual(loaded.types, [{ ...fields, categoryId, categoryCode: undefined }]);
  assert.deepEqual(loaded.categories, []);
  const request = (table) => requests.find((item) => item.url.pathname.endsWith(table));
  assert.equal(request('mulch_types').url.searchParams.get('order'), 'name.asc,id.asc');
  assert.equal(request('catalogue_administrators').url.searchParams.get('user_id'), 'eq.admin-a');
  fakeSupabase(({ url }) => ({ data: url.pathname.endsWith('mulch_types') ? [row] : [] }));
  assert.equal((await repository.loadMulchCatalogue('reader-a')).isAdmin, false);
});

test(
  'the mulch read asks for the mulch tables only: the saved materials and their categories',
  { todo: 'red: the living choices come from the plants query (Stage 5)' },
  async () => {
    const { requests } = fakeSupabase(({ url }) => ({ data: url.pathname.endsWith('mulch_types') ? [row] : [] }));
    const loaded = await repository.loadMulchCatalogue();
    assert.deepEqual(Object.keys(loaded).sort(), ['categories', 'types']);
    assert.deepEqual([...new Set(requests.map((item) => item.url.pathname.split('/').at(-1)))].sort(), [
      'mulch_categories',
      'mulch_types',
    ]);
    const { category_id: categoryId, ...fields } = row;
    assert.deepEqual(loaded.types, [{ ...fields, categoryId, categoryCode: undefined }]);
    assert.deepEqual(loaded.categories, []);
    const request = (table) => requests.find((item) => item.url.pathname.endsWith(table));
    assert.equal(request('mulch_types').url.searchParams.get('order'), 'name.asc,id.asc');
  },
);

test('saves only trimmed details and checks the loaded revision on edits', async () => {
  const { requests } = fakeSupabase(({ method }) => ({ data: method === 'PATCH' ? [{ ...row, version: 2 }] : row }));
  const details = { name: ' Straw ', notes: ' Dry material ', categoryId: 'organic' };
  const created = await repository.saveMulchType(details);
  assert.deepEqual(requests[0].body, { name: 'Straw', notes: 'Dry material', category_id: 'organic' });
  const updated = await repository.saveMulchType(details, created);
  assert.equal(updated.version, 2);
  assert.equal(requests[1].url.searchParams.get('id'), 'eq.mulch-a');
  assert.equal(requests[1].url.searchParams.get('version'), 'eq.1');
  assert.deepEqual(requests[1].body, requests[0].body);
});

test('catalogue settings round-trip and changing to sheet clears a previously saved depth', async () => {
  const { requests } = fakeSupabase(({ method, body, url }) => {
    if (method === 'PATCH')
      return { data: [{ ...row, estimate_mode: body.estimate_mode, default_depth_cm: body.default_depth_cm }] };
    return {
      data: url.pathname.endsWith('mulch_types') ? [{ ...row, estimate_mode: 'bulk', default_depth_cm: 2.5 }] : [],
    };
  });
  const {
    types: [bulk],
  } = await repository.loadMulchCatalogue('admin');
  assert.equal(bulk.defaultDepthCm, 2.5);
  assert.match(requests[0].url.searchParams.get('select'), /estimate_mode,default_depth_cm/);
  const sheet = await repository.saveMulchType({ name: row.name, notes: row.notes, estimateMode: 'sheet' }, bulk);
  assert.equal(requests.at(-1).body.default_depth_cm, null);
  assert.equal(sheet.estimateMode, 'sheet');
  assert.equal(sheet.defaultDepthCm, undefined);
});

test('validates before writing and reports duplicates, revoked access and conflicts', async () => {
  const { requests } = fakeSupabase(() => ({ data: row }));
  for (const details of [
    { name: '  ', notes: '' },
    { name: 'x'.repeat(101), notes: '' },
    { name: 'Straw', notes: 'x'.repeat(2001) },
  ])
    await assert.rejects(repository.saveMulchType(details), /name|notes/);
  assert.equal(requests.length, 0);
  for (const [code, message] of [
    ['23505', /already exists/],
    ['42501', /Only catalogue administrators/],
  ]) {
    fakeSupabase(() => ({ data: { code }, status: 400 }));
    await assert.rejects(repository.saveMulchType(row), message);
  }
  fakeSupabase(() => ({ data: [] }));
  await assert.rejects(repository.saveMulchType(row, row), /entry changed/);
  fakeSupabase(() => ({ data: { code: 'PGRST205' }, status: 404 }));
  await assert.rejects(repository.loadMulchCatalogue('admin-a'), /Something went wrong\. Try again\./);
});

test('removes mulch through the admin RPC with the loaded revision and reports failures', async () => {
  const { requests } = fakeSupabase(() => ({ data: null }));
  await repository.removeMulchType(row);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/delete_mulch_type');
  assert.deepEqual(requests[0].body, { p_entry_id: row.id, p_expected_version: row.version });
  for (const [code, message] of [
    ['42501', /Only catalogue administrators/],
    ['40001', /Someone changed this\. Reload and try again\./],
    ['unknown', /Something went wrong\. Try again\./],
  ]) {
    fakeSupabase(() => ({ data: { code }, status: 400 }));
    await assert.rejects(repository.removeMulchType(row), message);
  }
});

test('living choices derive automatically from flags, inherit cultivar eligibility and retain stable IDs', async () => {
  const categories = [{ id: 'living', code: 'living', name: 'Living mulch', notes: '', version: 1 }];
  const crop = {
    id: 'crop',
    name: 'Clover',
    familyId: 'family',
    notes: '',
    version: 2,
    plantSpacingCm: 10,
    rowSpacingCm: 20,
    borderDistanceCm: 15,
    livingMulchEnabled: true,
  };
  const cultivar = {
    id: 'cultivar',
    cropId: 'crop',
    name: 'White',
    notes: '',
    version: 1,
    plantSpacingCm: null,
    rowSpacingCm: null,
    borderDistanceCm: null,
    livingMulchEnabled: null,
  };
  const plants = { families: [], plants: [crop], cultivars: [cultivar], rules: [], isAdmin: false };
  let types = repository.livingMulchTypes(plants, categories);
  assert.deepEqual(
    types.map((type) => type.id),
    ['living:crop:crop', 'living:cultivar:cultivar'],
  );
  crop.name = 'Renamed';
  assert.equal(repository.livingMulchTypes(plants, categories)[0].id, types[0].id);
  cultivar.livingMulchEnabled = false;
  assert.equal(repository.livingMulchTypes(plants, categories).length, 1);
  crop.livingMulchEnabled = false;
  cultivar.livingMulchEnabled = true;
  assert.deepEqual(
    repository.livingMulchTypes(plants, categories).map((type) => type.id),
    ['living:cultivar:cultivar'],
  );
  crop.name = 'x'.repeat(100);
  cultivar.name = 'y'.repeat(100);
  assert.ok(repository.livingMulchTypes(plants, categories)[0].name.length <= 100);
});

test('repository refresh builds eligible living choices from the plants', async () => {
  let enabled = true;
  const { requests } = fakeSupabase(({ url }) => ({
    data: url.pathname.endsWith('mulch_types')
      ? []
      : url.pathname.endsWith('mulch_categories')
        ? [{ id: 'living', code: 'living', name: 'Living', notes: '', version: 1 }]
        : url.pathname.endsWith('crops')
          ? [{ id: 'crop', name: 'Basil', notes: '', version: 1, family_id: 'family', living_mulch_enabled: enabled }]
          : [],
  }));
  let data = await repository.loadMulchCatalogue('reader');
  assert.deepEqual(
    data.types.map((item) => item.name),
    ['Basil'],
  );
  const [living] = data.types;
  const count = requests.length;
  await assert.rejects(
    repository.saveMulchType({ name: 'Changed', notes: '' }, living),
    /managed from the plant catalogue/,
  );
  await assert.rejects(repository.removeMulchType(living), /managed from the plant catalogue/);
  assert.equal(requests.length, count);
  enabled = false;
  data = await repository.loadMulchCatalogue('reader');
  assert.equal(data.types.length, 0);
});

test('the mulch catalogue reads every material past the 1,000 rows of one answer', async () => {
  const types = Array.from({ length: 1001 }, (_, index) => ({ ...row, id: `mulch-${index}`, name: `M${index}` }));
  fakeSupabase(cappedTables({ mulch_types: types }));
  assert.equal((await repository.loadMulchCatalogue('reader-a')).types.length, 1001);
});
