/*
 * The sample catalogue that comes with the repository, db/sample-catalogue.json: a new database
 * takes the whole file, its Italian wording is up to date, and a garden can then be made in every
 * region. See docs/catalogues.md, "Source of truth and transfer".
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';

import { createDatabase } from '../../support/database.mjs';
import { supportedRegions } from '../../support/fixtures/catalogue.mjs';

const admin = '11111111-1111-4111-8111-111111111111';
const gardener = '22222222-2222-4222-8222-222222222222';
const sample = JSON.parse(await readFile(new URL('../../../db/sample-catalogue.json', import.meta.url), 'utf8'));
let db, result;

const rows = async (sql, params) => (await db.query(sql, params)).rows;

before(async () => {
  db = await createDatabase({ users: { [admin]: 'admin@example.test', [gardener]: 'gardener@example.test' } });
  await db.query('insert into public.catalogue_administrators(user_id) values ($1)', [admin]);
  // What npm run db:reset does for a local database.
  await db.query("update myco_meta.settings set value = 'true' where key = 'catalogue_import_enabled'");
  await db.as(admin);
  [{ result }] = await rows('select public.import_catalogue($1) as result', [sample]);
  await db.as();
});

after(() => db.close());

test('a new database takes every table and every column of the sample catalogue', async () => {
  const tables = (await rows('select private.catalogue_tables() as tables'))[0].tables;
  assert.deepEqual(
    Object.keys(sample.tables),
    tables,
    'The file lists the catalogue tables in the order of the import.',
  );
  assert.deepEqual(result.missingTables, []);
  assert.deepEqual(result.ignoredColumns, {}, 'A column the database no longer has is still in the file.');
  for (const table of tables) {
    assert.ok(sample.tables[table].length > 0, `${table} has no row in the sample`);
    assert.equal(result.tables[table], sample.tables[table].length, table);
  }
  const [tomato] = await rows("select formats from public.crops where name = 'Tomato'");
  assert.deepEqual(tomato.formats, ['F1', 'Standard']);
});

test('every name of the sample has Italian wording made from the text the entry has now', async () => {
  const stale = await rows(`select t.entity, e.label from public.catalogue_translations t
    join public.catalogue_translation_entries e on e.entity = t.entity and e.entry_id = t.entry_id
    where t.source_version <> e.source_version or t.source_fields <> e.source`);
  assert.deepEqual(stale, []);
  // A cultivar keeps its name in every language.
  const untranslated = await rows(`select e.entity, e.label from public.catalogue_translation_entries e
    where e.source ? 'name' and e.entity <> 'plant_cultivars' and not exists (
      select 1 from public.catalogue_translations t
      where t.entity = e.entity and t.entry_id = e.entry_id and t.locale = 'it' and t.fields ? 'name')`);
  assert.deepEqual(untranslated, []);
});

test('with the sample catalogue a garden can be made in every region on offer', async () => {
  await db.as(gardener);
  for (const regionCode of supportedRegions) {
    const [garden] = await rows(
      'insert into public.gardens(name, width_cm, length_cm, location) values ($1, 500, 300, $2) returning id',
      [`Garden in ${regionCode}`, { countryCode: 'IT', regionCode, displayName: regionCode }],
    );
    assert.ok(garden.id, regionCode);
  }
  await db.as();
});

test('the sample gives the app the materials and categories its own work looks for', async () => {
  const roles = await rows('select role from public.mulch_types where role is not null order by role');
  assert.deepEqual(
    roles.map((row) => row.role),
    ['compost', 'green_manure_cuttings'],
  );
  const looks = await rows('select name, look from public.mulch_types order by name');
  assert.deepEqual(
    looks.map((row) => [row.name, row.look]),
    [
      ['Bark', 'bark'],
      ['Cardboard', 'cardboard'],
      ['Compost', 'compost'],
      ['Grass clippings', 'grass'],
      ['Green manure cuttings', 'other'],
      ['Hay', 'hay'],
      ['Landscape fabric', 'fabric'],
      ['Leaves', 'leaves'],
      ['Straw', 'straw'],
    ],
    'each material is drawn as what it is',
  );
  const noted = await rows('select name from public.plant_families where green_manure_note order by name');
  assert.deepEqual(
    noted.map((row) => row.name),
    ['Brassicaceae'],
    'the green manure of the brassicas alone is noted before their own crops',
  );
  const kinds = await rows(
    'select preparation_kind from public.product_categories where preparation_kind is not null order by 1',
  );
  assert.deepEqual(
    kinds.map((row) => row.preparation_kind),
    ['compost', 'fertilizer', 'manure', 'pelleted_manure', 'soil_amendment'],
  );
  const [{ total }] = await rows('select sum(weight_percent)::int as total from public.seed_mixture_components');
  assert.equal(total, 100);
});
