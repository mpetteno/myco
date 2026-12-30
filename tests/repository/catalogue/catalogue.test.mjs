import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { cappedTables, fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/support/modules/catalogue.ts', 'catalogue-repository');
after(cleanupModules);

// What a family and a crop both have.
const entryRow = { id: 'family-a', name: 'Family A', notes: '', plant_spacing_cm: 30, row_spacing_cm: 40, version: 1 };
const familyRow = { ...entryRow, green_manure_note: false };

const plantRow = {
  ...entryRow,
  id: 'plant-a',
  name: 'Type A',
  family_id: familyRow.id,
  plant_spacing_cm: null,
  border_distance_cm: 25,
  scientific_name: '',
  living_mulch_enabled: false,
  moon_preference: 'any',
  formats: ['F1', 'Standard'],
};

const ruleRow = {
  id: 'rule-a',
  family_a_id: null,
  crop_a_id: plantRow.id,
  family_b_id: familyRow.id,
  crop_b_id: null,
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
  formats: [],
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
  assert.equal(data.families[0].greenManureNote, false);
  assert.equal('greenManureNote' in data.crops[0], false, 'a crop has no such tick');
  assert.equal(data.crops[0].familyId, familyRow.id);
  assert.equal(data.crops[0].plantSpacingCm, null);
  assert.equal(data.crops[0].borderDistanceCm, 25);
  assert.deepEqual(data.rules[0].first, { kind: 'crop', id: plantRow.id });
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
  assert.deepEqual(requests[0].body, {
    name: 'Family A',
    notes: '',
    plant_spacing_cm: 30,
    row_spacing_cm: 40,
    green_manure_note: false,
  });
  const crop = await repository.saveCrop({
    ...details,
    name: 'Type A',
    familyId: familyRow.id,
    plantSpacingCm: null,
  });
  assert.equal(crop.plantSpacingCm, null);
  assert.equal(crop.borderDistanceCm, 25);
  assert.equal(requests[1].body.border_distance_cm, 25);
  assert.equal('green_manure_note' in requests[1].body, false, 'the tick is a family’s alone');
  // A crop saved with no formats writes an empty list; the answer's list is the crop's.
  assert.deepEqual(requests[1].body.formats, []);
  assert.deepEqual(crop.formats, ['F1', 'Standard']);
  await repository.saveCrop(
    { ...details, name: 'Updated', familyId: familyRow.id, formats: [' F1 ', 'Grafted'] },
    crop,
  );
  assert.deepEqual(requests[2].body.formats, ['F1', 'Grafted']);
  assert.equal(requests[2].url.searchParams.get('id'), 'eq.plant-a');
  assert.equal(requests[2].url.searchParams.get('version'), 'eq.1');
  assert.ok(!('version' in requests[2].body));
});

test('a family is read and saved with the tick that notes its green manure before its own crops', async () => {
  const noted = { ...familyRow, green_manure_note: true };
  const { requests } = fakeSupabase(({ url, method }) => {
    if (method === 'PATCH') return { data: [{ ...noted, version: 2 }] };
    return { data: url.pathname.endsWith('plant_families') ? [familyRow] : [] };
  });
  const {
    families: [family],
  } = await repository.loadCatalogue();
  assert.equal(family.greenManureNote, false);
  const asked = requests.find((item) => item.url.pathname.endsWith('plant_families'));
  assert.match(asked.url.searchParams.get('select'), /(^|,)green_manure_note(,|$)/);
  const saved = await repository.saveFamily({ ...details, greenManureNote: true }, family);
  assert.equal(requests.at(-1).body.green_manure_note, true);
  assert.equal(saved.greenManureNote, true);
});

test('validates before writes and reports permission, duplicate and stale-entry errors', async () => {
  const { requests } = fakeSupabase(() => ({ data: { code: '42501' }, status: 403 }));
  await assert.rejects(repository.saveFamily({ ...details, plantSpacingCm: -1 }), /positive distance/);
  await assert.rejects(repository.saveCrop({ ...details, familyId: '' }), /Choose a plant family/);
  await assert.rejects(
    repository.saveCrop({ ...details, familyId: familyRow.id, borderDistanceCm: 12 }),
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

test('a new family sent again under its id writes what this press sends onto the row the first one wrote', async () => {
  const corrected = { ...familyRow, name: 'Corrected', version: 2 };
  const { requests } = fakeSupabase([
    { data: familyRow },
    { data: { code: '23505' }, status: 409 },
    { data: corrected },
  ]);
  await repository.saveFamily(details, undefined, familyRow.id);
  assert.equal(requests[0].body.id, familyRow.id);
  const family = await repository.saveFamily({ ...details, name: 'Corrected' }, undefined, familyRow.id);
  assert.deepEqual([family.id, family.name, family.version], [familyRow.id, 'Corrected', 2]);
  assert.equal(requests.length, 3);
  assert.equal(requests[2].method, 'PATCH');
  assert.equal(requests[2].url.searchParams.get('id'), `eq.${familyRow.id}`);
  assert.equal(requests[2].url.searchParams.get('version'), 'eq.1', 'only the row as the first press wrote it');
  assert.equal(requests[2].body.name, 'Corrected');
});

test('a new family sent again after the row of its id changed is refused as changed', async () => {
  fakeSupabase([{ data: { code: '23505' }, status: 409 }, { data: [] }, { data: { id: familyRow.id } }]);
  await assert.rejects(
    repository.saveFamily(details, undefined, familyRow.id),
    /This entry changed or you can no longer edit it/,
  );
});

test('a new family named as another one is refused as a duplicate, after looking for its own id', async () => {
  const { requests } = fakeSupabase([{ data: { code: '23505' }, status: 409 }, { data: [] }, { data: [] }]);
  await assert.rejects(repository.saveFamily(details, undefined, 'family-new'), /already exists/);
  assert.deepEqual(
    requests.map((request) => [request.method, request.url.searchParams.get('id')]),
    [
      ['POST', null],
      ['PATCH', 'eq.family-new'],
      ['GET', 'eq.family-new'],
    ],
  );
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
    ['plant_families', 'green_manure_note', 'yes'],
    ['plant_families', 'green_manure_note', undefined],
    ['crops', 'border_distance_cm', '25'],
    ['crops', 'moon_preference', 'full'],
    ['crops', 'formats', 'F1'],
    ['plant_cultivars', 'formats', undefined],
    ['companion_rules', 'relationship', 'friends'],
    ['companion_rules', 'crop_a_id', null],
    ['plant_cultivars', 'living_mulch_enabled', 'yes'],
  ]) {
    const tables = fullTables();
    if (value === undefined) delete tables[table][0][column];
    else tables[table][0][column] = value;
    fakeSupabase(({ url }) => ({ data: tables[url.pathname.split('/').at(-1)] }));
    await assert.rejects(
      repository.loadCatalogue(),
      (error) => error.name === 'DataError' && error.message.includes(column),
      `${table}.${column}`,
    );
  }
});

test('a cultivar carries its photo', async () => {
  const tables = fullTables();
  fakeSupabase(({ url }) => ({ data: tables[url.pathname.split('/').at(-1)] }));
  const data = await repository.loadCatalogue();
  assert.equal(data.cultivars[0].photoPath, 'catalogue/cultivar-a.jpg');
  assert.deepEqual(data.crops[0].formats, ['F1', 'Standard']);
  assert.deepEqual(data.cultivars[0].formats, []);
  assert.equal(data.cultivars[0].moonPreference, null);
});
