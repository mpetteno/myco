import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

// scripts/data/convert-catalogue.mjs turns an export made before the crops rename
// into one this database imports. `source` exports, `target` imports.
const admin = '11111111-1111-4111-8111-111111111111';
const red = { todo: 'red: the catalogue conversion script (Stage 4)' };
let source, target;

const row = async (db, sql, params) => (await db.query(sql, params)).rows[0];
const convert = async (data) => (await import('../../../scripts/data/convert-catalogue.mjs')).convertCatalogue(data);

async function build() {
  const db = await createDatabase({ users: { [admin]: 'admin@example.test' } });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values ($1)', [admin]);
  return db;
}

// The export as production wrote it before the rename: format 2, with the
// old table, column and translation names.
function beforeRename(data) {
  const name = (key) => key.replace(/^crops$/, 'plant_types').replace(/(^|_)crop(_a|_b)?_id$/, '$1plant_type$2_id');
  const rows = (table, list) =>
    list.map((entry) => {
      const renamed = Object.fromEntries(Object.entries(entry).map(([key, value]) => [name(key), value]));
      if (table === 'catalogue_translations' && renamed.entity === 'crops') renamed.entity = 'plant_types';
      return renamed;
    });
  return {
    ...data,
    formatVersion: 2,
    tables: Object.fromEntries(Object.entries(data.tables).map(([table, list]) => [name(table), rows(table, list)])),
  };
}

const setup = databaseCopies(async () => {
  source = await build();
  await source.exec(`
    insert into public.plant_families(name) values ('Solanaceae');
    insert into public.crops(name, family_id) select 'Tomato', id from public.plant_families;
    insert into public.plant_cultivars(name, crop_id) select 'Datterino', id from public.crops;
    insert into public.plant_guidance(crop_id, seedbed_transplant_min_days, seedbed_transplant_max_days)
      select id, 42, 56 from public.crops;
    insert into public.rotation_rules(current_crop_id, previous_family_id, relationship)
      select c.id, f.id, 'avoid_after' from public.crops c cross join public.plant_families f;
    insert into public.catalogue_translations(entity, entry_id, locale, fields, source_fields, source_version)
      select 'crops', id, 'it', '{"name":"Pomodoro"}', jsonb_build_object('name', name, 'notes', notes), version
      from public.crops;
  `);
  target = await build();
  return { source, target };
});

beforeEach(async () => {
  ({ source, target } = await setup());
  await source.as(admin);
  await target.as(admin);
  await target.query("update myco_meta.settings set value = 'true' where key = 'catalogue_import_enabled'");
});

afterEach(async () => {
  await source.close();
  await target.close();
});

test('an export from before the crops rename converts to one that imports', red, async () => {
  const exported = (await row(source, 'select public.export_catalogue() as data')).data;
  const { data, marked, halfFilled } = await convert(JSON.parse(JSON.stringify(beforeRename(exported))));
  assert.equal(data.formatVersion, 3);
  assert.deepEqual(Object.keys(data.tables), Object.keys(exported.tables));
  assert.deepEqual(data.tables.crops, exported.tables.crops);
  assert.deepEqual(data.tables.rotation_rules, exported.tables.rotation_rules);
  assert.deepEqual(data.tables.catalogue_translations, exported.tables.catalogue_translations);
  assert.deepEqual(halfFilled, []);
  // The seeded catalogue names compost and the amendment categories only in English.
  assert.deepEqual(marked.toSorted(), [
    'mulch_types compost: role compost',
    'product_categories Compost: preparation_kind compost',
    'product_categories Fertilizer: preparation_kind fertilizer',
    'product_categories Manure: preparation_kind manure',
    'product_categories Soil amendment: preparation_kind soil_amendment',
  ]);

  const result = (await row(target, 'select public.import_catalogue($1) as result', [data])).result;
  assert.equal(result.tables.crops, 1);
  assert.deepEqual(result.ignoredColumns, {});
  assert.equal((await row(target, "select role from public.mulch_types where name = 'compost'")).role, 'compost');
  assert.deepEqual(
    (await target.query('select name, preparation_kind from public.product_categories order by name')).rows,
    [
      { name: 'Compost', preparation_kind: 'compost' },
      { name: 'Crop care', preparation_kind: null },
      { name: 'Fertilizer', preparation_kind: 'fertilizer' },
      { name: 'Manure', preparation_kind: 'manure' },
      { name: 'Other', preparation_kind: null },
      { name: 'Soil amendment', preparation_kind: 'soil_amendment' },
    ],
  );
});

test('a kind or role already given is kept, and never given twice', red, async () => {
  const exported = (await row(source, 'select public.export_catalogue() as data')).data;
  const old = beforeRename(exported);
  const categories = old.tables.product_categories;
  categories.find((entry) => entry.name === 'Manure').preparation_kind = 'compost';
  old.tables.mulch_types.find((entry) => entry.name === 'leaves').role = 'compost';
  const { data, marked } = await convert(old);
  const kinds = Object.fromEntries(data.tables.product_categories.map((entry) => [entry.name, entry.preparation_kind]));
  assert.equal(kinds.Manure, 'compost');
  assert.equal(kinds.Compost, null);
  assert.equal(data.tables.mulch_types.find((entry) => entry.name === 'compost').role, null);
  assert.equal(marked.length, 2);
});

test('half-filled pairs are listed to fix by hand', red, async () => {
  const exported = (await row(source, 'select public.export_catalogue() as data')).data;
  const old = beforeRename(exported);
  old.tables.plant_guidance[0].seedbed_transplant_max_days = null;
  old.tables.product_categories.find((entry) => entry.name === 'Other').rate_amount = 50;
  const { halfFilled } = await convert(old);
  assert.deepEqual(halfFilled.toSorted(), [
    `plant_guidance ${old.tables.plant_guidance[0].id}: seedbed_transplant_min_days without seedbed_transplant_max_days`,
    'product_categories Other: rate_amount without rate_unit',
  ]);
});

test('only a format 2 catalogue export is converted', red, async () => {
  const exported = (await row(source, 'select public.export_catalogue() as data')).data;
  await assert.rejects(convert({ ...beforeRename(exported), formatVersion: 3 }), /format 2/);
  await assert.rejects(convert({ format: 'myco-garden', formatVersion: 2, tables: {} }), /format 2/);
});
