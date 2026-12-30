import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

// Two databases built from the same migrations: `source` plays production with a
// filled catalogue, `target` a local/dev database that imports its export.
const admin = '11111111-1111-4111-8111-111111111111';
const reader = '22222222-2222-4222-8222-222222222222';
const users = { [admin]: 'admin@example.test', [reader]: 'reader@example.test' };
const photoColumns = { plant_cultivars: 'photo_path', products: 'photo_path' };
let source, target, gardenId;

const row = async (db, sql, params) => (await db.query(sql, params)).rows[0];
const exportCatalogue = async (db) => (await row(db, 'select public.export_catalogue() as data')).data;

const importCatalogue = async (db, data) =>
  (await row(db, 'select public.import_catalogue($1) as result', [data])).result;

const enableImport = (db, enabled = true) =>
  db.query("update myco_meta.settings set value = $1 where key = 'catalogue_import_enabled'", [
    JSON.stringify(enabled),
  ]);

// What a browser download and upload does to the export.
const throughFile = (data) => JSON.parse(JSON.stringify(data));

async function build() {
  const db = await createDatabase({ users });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values ($1)', [admin]);
  return db;
}

// Rows an administrator would add in production: at least one in every
// catalogue table, with generated columns, cultivar overrides and two photos.
async function administratorEdits(db) {
  const id = async (sql, params) => (await row(db, sql, params)).id;
  const solanaceae = await id(
    "insert into public.plant_families(name, green_manure_note) values ('Solanaceae', true) returning id",
  );
  const alliums = await id("insert into public.plant_families(name) values ('Amaryllidaceae') returning id");
  const tomato = await id(
    "insert into public.crops(name, family_id, formats) values ('Tomato', $1, '{F1,Standard}') returning id",
    [solanaceae],
  );
  const garlic = await id("insert into public.crops(name, family_id) values ('Garlic', $1) returning id", [alliums]);
  const category = await id('select id from public.product_categories order by id limit 1');
  const profile = await id('select id from public.calendar_profiles order by id limit 1');
  const cultivar = await id(
    "insert into public.plant_cultivars(name, crop_id, formats) values ('Datterino', $1, '{Grafted}') returning id",
    [tomato],
  );
  const product = await id(
    "insert into public.products(name, category_id) values ('Fixture compost', $1) returning id",
    [category],
  );
  await db.query(
    "insert into public.plant_guidance(crop_id, cultivar_id, watering_notes, seedbed_transplant_min_days, seedbed_transplant_max_days) values ($1, null, 'Frequent, no standing water', 42, 56), ($1, $2, 'Less once fruit sets', null, null)",
    [tomato, cultivar],
  );
  await db.query(
    "insert into public.plant_depths(crop_id, cultivar_id, planting_method, depth_cm, notes) values ($1, null, 'seed', 0.5, ''), ($2, null, 'bulb', 5, 'Tip upwards')",
    [tomato, garlic],
  );
  await db.query('select private.save_calendar_entry(null, null, $1, $2)', [
    {
      crop_id: tomato,
      cultivar_id: cultivar,
      calendar_profile_id: profile,
      activity: 'transplant',
      planting_method: 'plant',
      notes: 'After the last frost',
    },
    JSON.stringify([
      { start_month: 4, end_month: 6 },
      { start_month: 11, end_month: 1 },
    ]),
  ]);
  // Rules store each pair once, in key order.
  const [first, second] = [tomato, garlic].sort();
  await db.query(
    "insert into public.companion_rules(crop_a_id, crop_b_id, relationship, notes) values ($1, $2, 'companion', 'Fixture pair')",
    [first, second],
  );
  await db.query(
    "insert into public.rotation_rules(current_family_id, previous_family_id, relationship) values ($1, $2, 'avoid_after')",
    [solanaceae, alliums],
  );
  // A care rule at each level: the family's, the crop's with its product category, and the
  // cultivar's, which says the crop's does not apply to it.
  await db.query(
    "insert into public.care_rules(family_id, kind, name, start_days, repeat_days) values ($1, 'plant_work', 'Hoe between the rows', 15, 15)",
    [solanaceae],
  );
  const feeding = await id(
    "insert into public.care_rules(crop_id, kind, name, notes, start_days, repeat_days, start_month, end_month, product_category_id, source_url) values ($1, 'feeding', 'Top dressing', 'Rich in potassium', 21, 21, 5, 9, $2, 'https://example.test/tomato') returning id",
    [tomato, category],
  );
  await db.query(
    "insert into public.care_rules(cultivar_id, replaces_id, applies, kind, name) values ($1, $2, false, 'feeding', 'Top dressing')",
    [cultivar, feeding],
  );
  // One statement, so the 100% total check sees the mixture with its component.
  await db.query(
    `with mixture as (insert into public.seed_mixtures(name) values ('Fixture mixture') returning id)
    insert into public.seed_mixture_components(mixture_id, crop_id, weight_percent, position)
    select id, $1, 100, 0 from mixture`,
    [tomato],
  );
  await db.query(
    "insert into public.preparation_rates(crop_id, category_id, rate_amount, rate_unit) values ($1, $2, 2.5, 'kg')",
    [tomato, category],
  );
  for (const [table, entry] of [
    ['plant_cultivars', cultivar],
    ['products', product],
  ]) {
    const image = crypto.randomUUID();
    const path = `catalogue/${image}`;
    await db.as(admin);
    assert.equal((await row(db, 'select public.stage_catalogue_photo($1) as ready', [image])).ready, false);
    await db.query("insert into storage.objects(bucket_id, name) values ('catalogue-images', $1)", [path]);
    await db.query(`update public.${table} set photo_path = $1 where id = $2`, [path, entry]);
    await db.as();
  }
  // One Italian translation for each kind of entry that has none yet.
  await db.query(`insert into public.catalogue_translations(entity, entry_id, locale, fields, source_fields, source_version)
    select distinct on (e.entity) e.entity, e.entry_id, 'it', '{}', '{}', e.source_version
    from public.catalogue_translation_entries e
    where not exists (select 1 from public.catalogue_translations t where t.entity = e.entity)
    order by e.entity, e.entry_id`);
}

// Production's catalogue with the administrator's edits; each test gets its own copy.
const sourceCopy = databaseCopies(async () => {
  const db = await build();
  await administratorEdits(db);
  return { db };
});

// A developer's database: the starter catalogue and one garden; each test gets its own copy.
const targetCopy = databaseCopies(async () => {
  const db = await build();
  const gardenId = (
    await row(
      db,
      `insert into public.gardens(owner_id, name, width_cm, length_cm, location)
    values ($1, 'Developer garden', 500, 500, $2) returning id`,
      [reader, { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).id;
  return { db, gardenId };
});

beforeEach(async () => {
  ({ db: source } = await sourceCopy());
  ({ db: target, gardenId } = await targetCopy());
});

afterEach(async () => {
  await source.close();
  await target.close();
});

// The target imports the source's catalogue, as a developer copying production would.
async function importSourceIntoTarget() {
  await source.as(admin);
  const data = throughFile(await exportCatalogue(source));
  await source.as();
  await target.as();
  await enableImport(target);
  await target.as(admin);
  await importCatalogue(target, data);
}

test('the catalogue table list covers every public table and follows foreign keys', async () => {
  const catalogue = (await row(source, 'select private.catalogue_tables() as tables')).tables;
  const environment = ['catalogue_administrators', 'photo_uploads'];
  const isUserData = (name) => name === 'gardens' || name.startsWith('garden_');
  const tables = (
    await source.query("select tablename from pg_tables where schemaname = 'public' order by 1")
  ).rows.map((r) => r.tablename);
  const unclassified = tables.filter(
    (name) => !catalogue.includes(name) && !environment.includes(name) && !isUserData(name),
  );
  assert.deepEqual(
    unclassified,
    [],
    "Add each new table to private.catalogue_tables() or to this test's non-catalogue lists.",
  );
  assert.equal(catalogue.filter((name) => isUserData(name) || environment.includes(name)).length, 0);
  assert.equal(new Set(catalogue).size, catalogue.length);

  const references = (
    await source.query(`select c.relname as child, p.relname as parent
    from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_class p on p.oid = k.confrelid
    join pg_namespace n on n.oid = c.relnamespace where k.contype = 'f' and n.nspname = 'public'`)
  ).rows;
  for (const { child, parent } of references) {
    if (catalogue.includes(child)) {
      if (parent === 'photo_uploads') continue; // photo references, cleared on import
      assert.ok(catalogue.includes(parent), `${child} references ${parent}, which is not in the catalogue`);
      assert.ok(catalogue.indexOf(parent) <= catalogue.indexOf(child), `${parent} must come before ${child}`);
    } else {
      assert.ok(!catalogue.includes(parent), `${child} references catalogue table ${parent}; the import truncates it`);
    }
  }
  // Translations have no foreign key to their entries, so they are loaded last and checked by the import.
  assert.equal(catalogue.at(-1), 'catalogue_translations');
  const translatable = (
    await source.query('select distinct entity from public.catalogue_translation_entries')
  ).rows.map((r) => r.entity);
  assert.deepEqual(
    translatable.filter((name) => !catalogue.includes(name)),
    [],
  );
});

test('only administrators export and import, and import stays off until enabled', async () => {
  await source.as(reader);
  await rejectsWith(exportCatalogue(source), '42501');
  await target.as(admin);
  assert.equal((await row(target, 'select public.catalogue_import_enabled() as enabled')).enabled, false);
  await source.as(admin);
  const data = throughFile(await exportCatalogue(source));
  await target.as(admin);
  await rejectsWith(importCatalogue(target, data), '55000');
  await target.as();
  await enableImport(target);
  await target.as(reader);
  await rejectsWith(importCatalogue(target, data), '42501');
  for (const role of ['anon', 'authenticated']) {
    const { granted } = await row(
      target,
      "select has_function_privilege($1, 'private.catalogue_tables()', 'execute') as granted",
      [role],
    );
    assert.equal(granted, false);
  }
  await source.as();
  await target.as();
});

test('an export imported into a fresh database reproduces the catalogue with the same IDs', async () => {
  await source.as(admin);
  const exported = await exportCatalogue(source);
  assert.equal(exported.format, 'myco-catalogue');
  assert.equal(exported.formatVersion, 1);
  const empty = Object.entries(exported.tables)
    .filter(([, rows]) => rows.length === 0)
    .map(([table]) => table);
  assert.deepEqual(empty, [], 'every catalogue table has fixture rows');
  assert.ok(exported.tables.plant_cultivars.some((entry) => entry.photo_path));
  for (const table of ['crops', 'plant_cultivars'])
    assert.ok(
      exported.tables[table].some((entry) => entry.formats.length > 0),
      `${table} has formats to carry`,
    );
  assert.ok(
    exported.tables.mulch_types.some((material) => material.look !== 'other'),
    'a material has a look to carry',
  );
  assert.deepEqual(
    exported.tables.plant_families.map((family) => [family.name, family.green_manure_note]).sort(),
    [
      ['Amaryllidaceae', false],
      ['Solanaceae', true],
    ],
    'a family has its green manure noted, to carry',
  );

  await target.as();
  await enableImport(target);
  await target.as(admin);
  const result = await importCatalogue(target, throughFile(exported));
  assert.deepEqual(result.missingTables, []);
  assert.deepEqual(result.ignoredColumns, {});
  for (const [table, rows] of Object.entries(exported.tables)) assert.equal(result.tables[table], rows.length, table);

  const imported = await exportCatalogue(target);
  const expected = structuredClone(exported.tables);
  for (const [table, column] of Object.entries(photoColumns)) for (const entry of expected[table]) entry[column] = null;
  assert.deepEqual(throughFile(imported.tables), throughFile(expected));

  // The target's own starter rows are gone: import replaces the whole catalogue.
  assert.equal(imported.tables.mulch_types.length, exported.tables.mulch_types.length);

  // Importing again gives the same result, and environment data stays as it was.
  await target.as();
  await enableImport(target);
  await target.as(admin);
  await importCatalogue(target, throughFile(exported));
  assert.deepEqual(throughFile((await exportCatalogue(target)).tables), throughFile(expected));
  await target.as();
  assert.equal((await row(target, 'select count(*)::int as n from public.gardens where id = $1', [gardenId])).n, 1);
  assert.equal((await row(target, 'select count(*)::int as n from public.catalogue_administrators')).n, 1);
  await source.as();
});

test('invalid files are rejected without changing the catalogue', async () => {
  await target.as();
  await enableImport(target);
  await target.as(admin);
  const before = throughFile(await exportCatalogue(target));
  const valid = throughFile(before);
  const invalid = [
    null,
    { ...valid, format: 'something-else' },
    { ...valid, formatVersion: 2 },
    { ...valid, formatVersion: 3 },
    // A file of the first format 1, from before the crops rename.
    { ...valid, tables: { ...valid.tables, plant_types: [] } },
    { ...valid, tables: [] },
    { ...valid, tables: { ...valid.tables, gardens: [] } },
    { ...valid, tables: { ...valid.tables, plant_families: {} } },
    { ...valid, tables: { ...valid.tables, plant_families: [1] } },
  ];
  for (const data of invalid) await rejectsWith(importCatalogue(target, data), '22023');
  assert.deepEqual(throughFile((await exportCatalogue(target)).tables), before.tables);
  await target.as();
});

test('exports from another schema version load: missing tables stay empty and unknown columns are reported', async () => {
  await importSourceIntoTarget();
  const data = throughFile(await exportCatalogue(target));
  await target.as();
  await enableImport(target);
  await target.as(admin);
  delete data.tables.preparation_rates;
  // A file from before a family said whether its green manure is noted has no such column.
  data.tables.plant_families = data.tables.plant_families.map(({ green_manure_note: _, ...family }) => ({
    ...family,
    retired_column: 'x',
  }));
  // A file from before crops and cultivars listed their formats has no such column.
  for (const table of ['crops', 'plant_cultivars'])
    data.tables[table] = data.tables[table].map(({ formats: _, ...entry }) => entry);
  // A file from before a material had a look has no such column either.
  data.tables.mulch_types = data.tables.mulch_types.map(({ look: _, ...material }) => material);
  const result = await importCatalogue(target, data);
  assert.deepEqual(result.missingTables, ['preparation_rates']);
  assert.deepEqual(result.ignoredColumns, { plant_families: ['retired_column'] });
  assert.equal(result.tables.preparation_rates, 0);
  const lists = await target.query(
    'select formats from public.crops union all select formats from public.plant_cultivars',
  );
  assert.ok(lists.rows.length > 0 && lists.rows.every((entry) => entry.formats.length === 0), 'the lists are empty');
  const looks = await target.query('select look from public.mulch_types');
  assert.ok(looks.rows.length > 0 && looks.rows.every((material) => material.look === 'other'), 'no look is chosen');
  const families = await target.query('select green_manure_note from public.plant_families');
  assert.ok(
    families.rows.length > 0 && families.rows.every((family) => family.green_manure_note === false),
    'no green manure is noted',
  );
  await target.as();
});

test('translations of entries the file does not contain are rejected with the catalogue unchanged', async () => {
  await target.as();
  await enableImport(target);
  await target.as(admin);
  const before = throughFile(await exportCatalogue(target));
  const data = throughFile(before);
  data.tables.catalogue_translations = [
    ...data.tables.catalogue_translations,
    { ...data.tables.catalogue_translations[0], entry_id: crypto.randomUUID() },
  ];
  await rejectsWith(importCatalogue(target, data), '23503');
  assert.deepEqual(throughFile((await exportCatalogue(target)).tables), before.tables);
  await target.as();
});

test('a care rule of a crop that is switched off after it was translated still exports a file that imports', async () => {
  const family = await row(source, "select id from public.care_rules where name = 'Hoe between the rows'");
  const tomato = await row(source, "select id from public.crops where name = 'Tomato'");
  const own = await row(
    source,
    "insert into public.care_rules(crop_id, replaces_id, kind, name) values ($1, $2, 'plant_work', 'Hoe lightly') returning id, version",
    [tomato.id, family.id],
  );
  await source.query(
    `insert into public.catalogue_translations(entity, entry_id, locale, fields, source_fields, source_version)
      values ('care_rules', $1, 'it', '{"name":"Sarchiare piano"}', '{"name":"Hoe lightly"}', $2)`,
    [own.id, own.version],
  );
  await source.query('update public.care_rules set applies = false where id = $1', [own.id]);

  await importSourceIntoTarget();
  const carried = await row(target, 'select applies from public.care_rules where id = $1', [own.id]);
  assert.equal(carried.applies, false);
  const words = await target.query('select 1 from public.catalogue_translations where entry_id = $1', [own.id]);
  assert.equal(words.rows.length, 0, 'a rule that only says "does not apply" has no words to translate');
  await target.as();
});

test('a successful import turns import off; a refused one leaves it on', async () => {
  const enabled = async () => (await row(target, 'select public.catalogue_import_enabled() as on')).on;
  await source.as(admin);
  const data = throughFile(await exportCatalogue(source));
  await target.as();
  await enableImport(target);
  await target.as(admin);
  await rejectsWith(importCatalogue(target, { ...data, formatVersion: 2 }), '22023');
  assert.equal(await enabled(), true, 'a refused import leaves import on');
  await importCatalogue(target, data);
  assert.equal(await enabled(), false);
  await rejectsWith(importCatalogue(target, data), '55000');
  await source.as();
  await target.as();
});

test('the database checks stay on during an import: a bad mixture or a living material is refused as a whole', async () => {
  await source.as(admin);
  const exported = throughFile(await exportCatalogue(source));
  await source.as();
  await target.as(admin);
  const before = throughFile(await exportCatalogue(target));
  const living = exported.tables.mulch_categories.find((category) => category.code === 'living');
  const [first, ...others] = exported.tables.seed_mixture_components;
  const files = {
    'a mixture that does not total 100%': {
      ...exported.tables,
      seed_mixture_components: [{ ...first, weight_percent: first.weight_percent - 1 }, ...others],
    },
    'a material of the living category': {
      ...exported.tables,
      mulch_types: exported.tables.mulch_types.map((material, index) =>
        index === 0 ? { ...material, category_id: living.id } : material,
      ),
    },
  };
  for (const [name, tables] of Object.entries(files)) {
    await target.as();
    await enableImport(target);
    await target.as(admin);
    await assert.rejects(importCatalogue(target, { ...exported, tables }), { code: '23514' }, name);
    assert.deepEqual(throughFile((await exportCatalogue(target)).tables), before.tables, name);
  }
  await target.as();
});

test('import hands the photos of the replaced entries to cleanup', async () => {
  await source.as();
  const attached =
    "select count(*)::int as n from public.photo_uploads where path like 'catalogue/%' and state = 'attached'";
  assert.equal((await row(source, attached)).n, 2);
  await enableImport(source);
  await source.as(admin);
  await importCatalogue(source, throughFile(await exportCatalogue(source)));
  await source.as();
  assert.equal((await row(source, attached)).n, 0);
  assert.equal(
    (
      await row(
        source,
        `select count(*)::int as n from public.photo_uploads
    where path like 'catalogue/%' and state = 'retired' and collect_after <= now()`,
      )
    ).n,
    2,
  );
  await enableImport(source, false);
});
