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
};

const ruleRow = {
  id: 'rule-a',
  family_a_id: familyRow.id,
  plant_type_a_id: null,
  family_b_id: null,
  plant_type_b_id: plantRow.id,
  relationship: 'companion',
  notes: '',
  version: 1,
};

const details = { name: ' Family A ', notes: '', plantSpacingCm: 30, rowSpacingCm: 40, borderDistanceCm: 25 };

test('loads the app-wide catalogue and checks only the current user’s administrator membership', async () => {
  const tables = {
    plant_families: [familyRow],
    plant_types: [plantRow],
    companion_rules: [ruleRow],
    catalogue_administrators: [{ user_id: 'admin-a' }],
  };
  const { requests } = fakeSupabase(({ url }) => ({ data: tables[url.pathname.split('/').at(-1)] }));
  const data = await repository.loadCatalogue('admin-a');
  assert.equal(data.isAdmin, true);
  assert.equal(data.plants[0].familyId, familyRow.id);
  assert.equal(data.plants[0].plantSpacingCm, null);
  assert.equal(data.plants[0].borderDistanceCm, 25);
  assert.deepEqual(data.rules[0].first, { kind: 'family', id: familyRow.id });
  assert.equal(
    requests.find((item) => item.url.pathname.endsWith('catalogue_administrators')).url.searchParams.get('user_id'),
    'eq.admin-a',
  );
  tables.catalogue_administrators = [];
  assert.equal((await repository.loadCatalogue('reader-a')).isAdmin, false);
});

test('writes trimmed family and plant details and protects updates with the loaded version', async () => {
  const { requests } = fakeSupabase(({ url, method }) => ({
    data:
      method === 'PATCH' ? [{ ...plantRow, version: 2 }] : url.pathname.endsWith('plant_types') ? plantRow : familyRow,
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

test('canonicalizes companion pairs and writes suggestions and warnings without hard restrictions', async () => {
  const { requests } = fakeSupabase(() => ({ data: ruleRow }));
  await repository.saveRule({
    first: { kind: 'plant', id: plantRow.id },
    second: { kind: 'family', id: familyRow.id },
    relationship: 'caution',
    notes: ' Optional warning ',
  });
  assert.deepEqual(requests[0].body, {
    family_a_id: familyRow.id,
    plant_type_a_id: null,
    family_b_id: null,
    plant_type_b_id: plantRow.id,
    cultivar_a_id: null,
    cultivar_b_id: null,
    relationship: 'caution',
    notes: 'Optional warning',
  });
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
    /changed or your administrator access/,
  );
});

test('cultivar companion endpoints are canonicalized, persisted and loaded distinctly', async () => {
  const row = { ...ruleRow, family_a_id: null, cultivar_a_id: 'variety', cultivar_b_id: null };
  const { requests } = fakeSupabase(() => ({ data: row }));
  const saved = await repository.saveRule({
    first: { kind: 'plant', id: plantRow.id },
    second: { kind: 'cultivar', id: 'variety' },
    relationship: 'companion',
    notes: '',
  });
  assert.equal(requests[0].body.cultivar_a_id, 'variety');
  assert.equal(requests[0].body.plant_type_a_id, null);
  assert.equal(requests[0].body.family_a_id, null);
  assert.equal(requests[0].body.plant_type_b_id, plantRow.id);
  assert.deepEqual(saved.first, { kind: 'cultivar', id: 'variety' });
});

test(
  'the catalogue reads every row of a list past the 1,000 rows of one answer',
  { todo: 'red: a whole-list read stops at 1,000 rows (Stage 2)' },
  async () => {
    const many = (count, make) => Array.from({ length: count }, (_, index) => make(index));
    fakeSupabase(
      cappedTables({
        plant_families: [familyRow],
        plant_types: [plantRow],
        companion_rules: many(1001, (index) => ({ ...ruleRow, id: `rule-${index}` })),
        plant_cultivars: many(1001, (index) => ({
          id: `cultivar-${index}`,
          name: `C${index}`,
          notes: '',
          version: 1,
          plant_type_id: plantRow.id,
        })),
      }),
    );
    const data = await repository.loadCatalogue('reader-a');
    assert.equal(data.rules.length, 1001);
    assert.equal(data.cultivars.length, 1001);
  },
);
