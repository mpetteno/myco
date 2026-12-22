import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { cappedTables, fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/support/modules/catalogue.ts', 'catalogue-repository');
after(cleanupModules);
const familyRow = { id: 'family-a', name: 'Family A', notes: '', plant_spacing_cm: 30, row_spacing_cm: 40, version: 1 };

const plantRow = {
  ...familyRow,
  id: 'plant-a',
  name: 'Type A',
  family_id: familyRow.id,
  plant_spacing_cm: null,
  border_distance_cm: 25,
  scientific_name: '',
  living_mulch_enabled: false,
  moon_preference: 'any',
};

const ruleRow = {
  id: 'rule-a',
  family_a_id: familyRow.id,
  crop_a_id: null,
  family_b_id: null,
  crop_b_id: plantRow.id,
  cultivar_a_id: null,
  cultivar_b_id: null,
  relationship: 'companion',
  notes: '',
  version: 1,
};

const cultivarRow = {
  id: 'cultivar-a',
  name: 'Cultivar A',
  notes: '',
  version: 1,
  crop_id: plantRow.id,
  plant_spacing_cm: null,
  row_spacing_cm: null,
  border_distance_cm: null,
  living_mulch_enabled: null,
  moon_preference: null,
  photo_path: 'catalogue/cultivar-a.jpg',
};

const details = { name: ' Family A ', notes: '', plantSpacingCm: 30, rowSpacingCm: 40, borderDistanceCm: 25 };

test('loads the app-wide catalogue; the administrator read asks for the rows the database shows the caller', async () => {
  const tables = {
    plant_families: [familyRow],
    crops: [plantRow],
    companion_rules: [ruleRow],
    catalogue_administrators: [{ user_id: 'admin-a' }],
  };
  const { requests } = fakeSupabase(({ url }) => ({ data: tables[url.pathname.split('/').at(-1)] }));
  const data = await repository.loadCatalogue();
  assert.equal('isAdmin' in data, false, 'the flag is its own read');
  assert.ok(!requests.some((item) => item.url.pathname.endsWith('catalogue_administrators')));
  assert.equal(data.plants[0].familyId, familyRow.id);
  assert.equal(data.plants[0].plantSpacingCm, null);
  assert.equal(data.plants[0].borderDistanceCm, 25);
  assert.deepEqual(data.rules[0].first, { kind: 'family', id: familyRow.id });
  // The table's row rule shows a person only their own row, so the read names nobody.
  assert.equal(await repository.isCatalogueAdmin(), true);
  const asked = requests.find((item) => item.url.pathname.endsWith('catalogue_administrators'));
  assert.equal(asked.url.searchParams.get('user_id'), null);
  tables.catalogue_administrators = [];
  assert.equal(await repository.isCatalogueAdmin(), false);
});

test('writes trimmed family and plant details and protects updates with the loaded version', async () => {
  const { requests } = fakeSupabase(({ url, method }) => ({
    data: method === 'PATCH' ? [{ ...plantRow, version: 2 }] : url.pathname.endsWith('crops') ? plantRow : familyRow,
  }));
  const family = await repository.saveFamily(details);
  assert.equal(family.name, familyRow.name);
  assert.deepEqual(requests[0].body, { name: 'Family A', notes: '', plant_spacing_cm: 30, row_spacing_cm: 40 });
  const plant = await repository.savePlant({
    ...details,
    name: 'Type A',
    familyId: familyRow.id,
    plantSpacingCm: null,
  });
  assert.equal(plant.plantSpacingCm, null);
  assert.equal(plant.borderDistanceCm, 25);
  assert.equal(requests[1].body.border_distance_cm, 25);
  await repository.savePlant({ ...details, name: 'Updated', familyId: familyRow.id }, plant);
  assert.equal(requests[2].url.searchParams.get('id'), 'eq.plant-a');
  assert.equal(requests[2].url.searchParams.get('version'), 'eq.1');
  assert.ok(!('version' in requests[2].body));
});

test('validates before writes and reports permission, duplicate and stale-entry errors', async () => {
  const { requests } = fakeSupabase(() => ({ data: { code: '42501' }, status: 403 }));
  await assert.rejects(repository.saveFamily({ ...details, plantSpacingCm: -1 }), /positive distance/);
  await assert.rejects(repository.savePlant({ ...details, familyId: '' }), /Choose a plant family/);
  await assert.rejects(
    repository.savePlant({ ...details, familyId: familyRow.id, borderDistanceCm: 12 }),
    /Border distance/,
  );
  assert.equal(requests.length, 0);
  await assert.rejects(repository.saveFamily(details), /Only catalogue administrators/);
  fakeSupabase(() => ({ data: { code: '23505' }, status: 409 }));
  await assert.rejects(repository.saveFamily(details), /already exists/);
  fakeSupabase(() => ({ data: [] }));
  await assert.rejects(
    repository.saveFamily(details, { id: familyRow.id, version: 1 }),
    /This entry changed or you can no longer edit it/,
  );
});

const createdFamily = {
  todo: 'red: a new family is inserted under its id and found again after a lost answer (Stage 6zg)',
};

test(
  'a new family is inserted under the id the app gives it, and a second insert of that id answers the family',
  createdFamily,
  async () => {
    const { requests } = fakeSupabase([
      { data: familyRow },
      { data: { code: '23505' }, status: 409 },
      { data: familyRow },
    ]);
    await repository.saveFamily(details, undefined, familyRow.id);
    assert.equal(requests[0].body.id, familyRow.id);
    const family = await repository.saveFamily(details, undefined, familyRow.id);
    assert.equal(family.id, familyRow.id);
    assert.equal(requests.length, 3);
    assert.equal(requests[2].method, 'GET');
    assert.equal(requests[2].url.searchParams.get('id'), `eq.${familyRow.id}`);
  },
);

test('a new family named as another one is refused as a duplicate, after looking for its own id', async () => {
  fakeSupabase([{ data: { code: '23505' }, status: 409 }, { data: [] }]);
  await assert.rejects(repository.saveFamily(details, undefined, 'family-new'), /already exists/);
});

test('the catalogue reads every row of a list past the 1,000 rows of one answer', async () => {
  const many = (count, make) => Array.from({ length: count }, (_, index) => make(index));
  fakeSupabase(
    cappedTables({
      plant_families: [familyRow],
      crops: [plantRow],
      companion_rules: many(1001, (index) => ({ ...ruleRow, id: `rule-${index}` })),
      plant_cultivars: many(1001, (index) => ({ ...cultivarRow, id: `cultivar-${index}`, name: `C${index}` })),
    }),
  );
  const data = await repository.loadCatalogue();
  assert.equal(data.rules.length, 1001);
  assert.equal(data.cultivars.length, 1001);
});

// Every column the plant catalogue reads, as the database sends it.
const fullTables = () =>
  structuredClone({
    plant_families: [familyRow],
    crops: [plantRow],
    companion_rules: [ruleRow],
    plant_cultivars: [cultivarRow],
  });

test('a plant catalogue row in a wrong shape fails with its column’s name', async () => {
  for (const [table, column, value] of [
    ['plant_families', 'notes', undefined],
    ['crops', 'border_distance_cm', '25'],
    ['crops', 'moon_preference', 'full'],
    ['companion_rules', 'relationship', 'friends'],
    ['companion_rules', 'family_a_id', null],
    ['plant_cultivars', 'living_mulch_enabled', 'yes'],
  ]) {
    const tables = fullTables();
    if (value === undefined) delete tables[table][0][column];
    else tables[table][0][column] = value;
    fakeSupabase(({ url }) => ({ data: tables[url.pathname.split('/').at(-1)] }));
    // A rule whose first side names nothing is refused by the crop column, the last it reads.
    const named = column === 'family_a_id' ? 'crop_a_id' : column;
    await assert.rejects(
      repository.loadCatalogue(),
      (error) => error.name === 'DataError' && error.message.includes(named),
      `${table}.${column}`,
    );
  }
});

test('a variety carries its photo', async () => {
  const tables = fullTables();
  fakeSupabase(({ url }) => ({ data: tables[url.pathname.split('/').at(-1)] }));
  const data = await repository.loadCatalogue();
  assert.equal(data.cultivars[0].photoPath, 'catalogue/cultivar-a.jpg');
  assert.equal(data.cultivars[0].moonPreference, null);
});
