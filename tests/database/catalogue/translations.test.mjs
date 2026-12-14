import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';

import { actAs, createDatabase } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const admin = '11111111-1111-4111-8111-111111111111',
  reader = '22222222-2222-4222-8222-222222222222';

let db, family, crop, guidance, sourceVersion, beforeRows;
const asUser = (id) => actAs(db, id);
const rejected = (promise, code) => assert.rejects(promise, (error) => error.code === code);

async function canonical() {
  return (
    await db.query(
      `select jsonb_build_object('families',(select jsonb_agg(to_jsonb(t) order by id) from public.plant_families t),'plants',(select jsonb_agg(to_jsonb(t) order by id) from public.plant_types t),'gardens',(select jsonb_agg(to_jsonb(t) order by id) from public.gardens t)) data`,
    )
  ).rows[0].data;
}

const batch = (changes, source = sourceVersion, entity = 'plant_types', entry = crop) =>
  db.query('select public.save_catalogue_translations($1,$2,$3,$4) saved', [
    entity,
    entry,
    source,
    JSON.stringify(changes),
  ]);

const save = async (locale, fields, version = 0, source = sourceVersion, entity = 'plant_types') =>
  (await batch([{ locale, expected_version: version, fields }], source, entity)).rows[0].saved[0];

const translation = async (locale) =>
  (
    await db.query('select * from public.catalogue_translations where entity=$1 and entry_id=$2 and locale=$3', [
      'plant_types',
      crop,
      locale,
    ])
  ).rows[0];

before(async () => {
  db = await createDatabase({ users: { [admin]: 'admin@example.test', [reader]: 'reader@example.test' } });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [admin]);
  family = (await db.query("insert into public.plant_families(name) values('Translation fixture family') returning id"))
    .rows[0].id;
  crop = (
    await db.query(
      "insert into public.plant_types(name,notes,family_id,plant_spacing_cm,row_spacing_cm) values('Translation fixture crop','Original note',$1,30,40) returning id",
      [family],
    )
  ).rows[0].id;
  guidance = (
    await db.query(
      "insert into public.plant_guidance(plant_type_id,watering_notes) values($1,'Frequent, no standing water') returning id",
      [crop],
    )
  ).rows[0].id;
  sourceVersion = Number(
    (await db.query('select version from public.plant_types where id=$1', [crop])).rows[0].version,
  );
  await db.query(
    "insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Original garden',300,300,$2)",
    [
      reader,
      { countryCode: 'IT', regionCode: 'IT-25', enteredLocation: 'Lombardia', displayName: 'Lombardia, Italia' },
    ],
  );
  beforeRows = await canonical();
});

after(() => db.close());

test('every translatable entry is listed with its source text, version and references', async () => {
  await asUser(reader);
  const [entry] = (
    await db.query("select * from public.catalogue_translation_entries where entity='plant_types' and entry_id=$1", [
      crop,
    ])
  ).rows;
  assert.deepEqual(entry.source, { name: 'Translation fixture crop', notes: 'Original note' });
  assert.equal(entry.source_version, sourceVersion);
  const [care] = (await db.query('select * from public.catalogue_translation_entries where entry_id=$1', [guidance]))
    .rows;
  assert.equal(care.entity, 'plant_guidance');
  assert.deepEqual(care.source, { watering_notes: 'Frequent, no standing water' });
  assert.deepEqual(care.context, { plant_type_id: crop, cultivar_id: null });
  const entities = (
    await db.query('select distinct entity from public.catalogue_translation_entries order by entity')
  ).rows.map((row) => row.entity);
  assert.deepEqual(entities, [
    'calendar_profiles',
    'mulch_categories',
    'mulch_types',
    'plant_families',
    'plant_guidance',
    'plant_types',
    'product_categories',
  ]);
});

test('readers can browse translations while only administrators can write through the guarded RPC', async () => {
  await asUser(reader);
  await db.query('select * from public.catalogue_translations');
  await rejected(save('it', { name: 'Coltura di prova' }), '42501');
  const direct = () =>
    db.query(
      "insert into public.catalogue_translations(entity,entry_id,locale,fields,source_version,source_fields) values('plant_types',$1,'it','{}',1,'{}')",
      [crop],
    );
  await rejected(direct(), '42501');
  await asUser(admin);
  const row = await save('it', { name: 'Coltura di prova', notes: 'Nota italiana' });
  assert.equal(row.version, 1);
  assert.equal(row.source_version, sourceVersion);
  assert.equal(row.fields.name, 'Coltura di prova');
  assert.deepEqual(row.source_fields, { name: 'Translation fixture crop', notes: 'Original note' });
  await rejected(direct(), '42501');
  await rejected(db.query('update public.catalogue_translations set version=99 where entry_id=$1', [crop]), '42501');
  await rejected(db.query('delete from public.catalogue_translations where entry_id=$1', [crop]), '42501');
  await actAs(db);
  assert.deepEqual(await canonical(), beforeRows);
  await asUser(reader);
  assert.equal(
    (
      await db.query(
        "select fields->>'name' name from public.catalogue_translations where entry_id=$1 and locale='it'",
        [crop],
      )
    ).rows[0].name,
    'Coltura di prova',
  );
});

test('anonymous access is denied for the view, the table and the save RPC', async () => {
  await actAs(db, null, 'anon');
  for (const table of ['catalogue_translation_entries', 'catalogue_translations'])
    await rejected(db.query(`select * from public.${table}`), '42501');
  await rejected(batch([]), '42501');
});

test('translation and source revisions reject stale writers without overwriting other languages', async () => {
  await asUser(admin);
  await rejected(save('it', { name: 'Stale' }, 0), '40001');
  const english = await save('en', { name: 'Custom English' });
  assert.equal(english.version, 1);
  const italian = await save('it', { name: null, notes: '' }, 1);
  assert.equal(italian.version, 2);
  assert.deepEqual(italian.fields, { name: null, notes: '' });
  await rejected(save('it', { name: 'Wrong source' }, 2, sourceVersion + 1), '40001');
  assert.equal((await translation('en')).fields.name, 'Custom English');
});

test('two-language saves are atomic and duplicate languages, unsupported fields and invalid text are rejected', async () => {
  await asUser(admin);
  await rejected(
    batch([
      { locale: 'en', expected_version: 1, fields: { name: 'Must roll back' } },
      { locale: 'it', expected_version: 1, fields: { name: 'Stale' } },
    ]),
    '40001',
  );
  assert.equal((await translation('en')).fields.name, 'Custom English');
  await rejected(
    batch([
      { locale: 'en', expected_version: 1, fields: {} },
      { locale: 'en', expected_version: 1, fields: {} },
    ]),
    '22023',
  );
  await rejected(batch([]), '22023');
  for (const fields of [
    { name: '' },
    { name: 'x'.repeat(101) },
    { notes: 'x'.repeat(2001) },
    { notes: 55 },
    { plant_spacing_cm: 50 },
    { scientific_name: 'Translated' },
    { name: [] },
  ])
    await rejected(save('it', fields, 2), '23514');
  await rejected(save('fr', {}, 2), '22023');
  await rejected(save('it', {}, 2, sourceVersion, 'plant_types; drop table public.gardens'), '22023');
  await rejected(save('it', {}, 2, sourceVersion, 'gardens'), '22023');
  const result = (
    await batch([
      { locale: 'en', expected_version: 1, fields: { name: 'English revised' } },
      { locale: 'it', expected_version: 2, fields: { name: 'Italiano rivisto' } },
    ])
  ).rows[0].saved;
  assert.deepEqual(
    result.map((row) => row.locale),
    ['en', 'it'],
  );
  assert.deepEqual(
    result.map((row) => row.version),
    [2, 3],
  );
  await actAs(db);
  assert.deepEqual(await canonical(), beforeRows);
});

test('translations are removed with their entry and cannot be saved for a missing one', async () => {
  await actAs(db);
  const id = (
    await db.query(
      "insert into public.plant_types(name,family_id) values('Removed translation fixture',$1) returning id",
      [family],
    )
  ).rows[0].id;
  await asUser(admin);
  await batch([{ locale: 'it', expected_version: 0, fields: { name: 'Da rimuovere' } }], 1, 'plant_types', id);
  // The same id under another kind of entry is a different translation.
  await actAs(db);
  await db.query(
    'insert into public.catalogue_translations(entity,entry_id,locale,fields,source_version,source_fields) values(\'plant_families\',$1,\'it\',\'{"name":"Altra voce"}\',1,\'{"name":"Other entry"}\')',
    [id],
  );
  await db.query('delete from public.plant_types where id=$1', [id]);
  assert.deepEqual((await db.query('select entity from public.catalogue_translations where entry_id=$1', [id])).rows, [
    { entity: 'plant_families' },
  ]);
  await asUser(admin);
  await rejected(
    batch([{ locale: 'it', expected_version: 0, fields: { name: 'Orfana' } }], 1, 'plant_types', id),
    '40001',
  );
});
