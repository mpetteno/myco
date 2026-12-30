import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const admin = '11111111-1111-4111-8111-111111111111',
  reader = '22222222-2222-4222-8222-222222222222';

let db, family, crop, cultivar, category;

// An administrator, a family with a crop and its cultivar, and a product category; each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({ users: { [admin]: 'admin@example.test', [reader]: 'reader@example.test' } });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [admin]);
  const id = async (sql, params) => (await db.query(sql, params)).rows[0].id;
  family = await id("insert into public.plant_families(name) values('Solanaceae') returning id");
  crop = await id("insert into public.crops(name,family_id) values('Tomato',$1) returning id", [family]);
  cultivar = await id("insert into public.plant_cultivars(name,crop_id) values('Datterino',$1) returning id", [crop]);
  category = await id('select id from public.product_categories order by id limit 1');
  return { db, family, crop, cultivar, category };
});

beforeEach(async () => ({ db, family, crop, cultivar, category } = await setup()));

afterEach(() => db.close());

const version = async (table, id) =>
  Number((await db.query(`select version from public.${table} where id=$1`, [id])).rows[0].version);

const addRule = async (owner, values = {}) => {
  const row = { kind: 'plant_work', name: 'Hoe between the rows', ...owner, ...values };
  const columns = Object.keys(row);
  const sql = `insert into public.care_rules(${columns.join(',')}) values(${columns.map((_, index) => `$${index + 1}`).join(',')}) returning id`;
  return (await db.query(sql, Object.values(row))).rows[0].id;
};

test('everyone signed in reads the care rules, and no client writes them directly', async () => {
  const rule = await addRule({ crop_id: crop });
  for (const user of [reader, admin]) {
    await db.as(user);
    assert.equal((await db.query('select id from public.care_rules')).rows.length, 1);
    await rejectsWith(
      db.query("insert into public.care_rules(crop_id,kind,name) values($1,'feeding','Feed')", [crop]),
      '42501',
    );
    await rejectsWith(db.query("update public.care_rules set name='Other' where id=$1", [rule]), '42501');
    await rejectsWith(db.query('delete from public.care_rules where id=$1', [rule]), '42501');
  }
  await db.as(null, 'anon');
  await rejectsWith(db.query('select id from public.care_rules'), '42501');
});

test('a care rule has one owner, a family rule replaces nothing, and only a replacement can be switched off', async () => {
  await rejectsWith(addRule({}), '23514');
  await rejectsWith(addRule({ family_id: family, crop_id: crop }), '23514');
  const familyRule = await addRule({ family_id: family });
  const cropRule = await addRule({ crop_id: crop });
  await rejectsWith(addRule({ family_id: family, replaces_id: cropRule }), '23514');
  await rejectsWith(addRule({ crop_id: crop, applies: false }), '23514');
  await addRule({ crop_id: crop, replaces_id: familyRule, applies: false });
  // One owner replaces a rule once; another owner may replace the same rule.
  await rejectsWith(addRule({ crop_id: crop, replaces_id: familyRule }), '23505');
  await addRule({ cultivar_id: cultivar, replaces_id: familyRule });
});

test('the timing of a care rule keeps its bounds: days, a last day after the first, and both months or none', async () => {
  const owner = { crop_id: crop };
  await addRule(owner, { start_days: 0, repeat_days: 1, end_days: 0, start_month: 11, end_month: 2 });
  await addRule(owner, { name: 'Advice only' });
  for (const values of [
    { start_days: -1 },
    { start_days: 731 },
    { repeat_days: 0 },
    { repeat_days: 366 },
    { start_days: 20, end_days: 19 },
    { start_month: 6 },
    { end_month: 8 },
    { start_month: 0, end_month: 8 },
    { start_month: 6, end_month: 13 },
    { kind: 'watering' },
    { source_url: 'x'.repeat(501) },
  ])
    await rejectsWith(addRule(owner, values), '23514');
});

test('a mulch rule says whether to mulch, and only it says how the mulch is laid and how long a sowing waits', async () => {
  const owner = { crop_id: crop };
  const mulch = { kind: 'mulch', name: 'Straw', mulch_advice: 'advised' };
  await addRule(owner, { ...mulch, mulch_form: 'loose', start_days: 14, sowing_start_days: 30, end_days: 60 });
  await addRule(owner, { ...mulch, name: 'Film', mulch_advice: 'optional', mulch_form: 'sheet' });
  await addRule(owner, { ...mulch, name: 'None', mulch_advice: 'avoid' });
  for (const values of [
    // A mulch rule needs its advice, and no other kind has one.
    { kind: 'mulch', name: 'Bare' },
    { mulch_advice: 'advised' },
    { mulch_form: 'loose' },
    { sowing_start_days: 10 },
    { ...mulch, mulch_advice: 'always' },
    { ...mulch, mulch_form: 'gravel' },
    { ...mulch, sowing_start_days: -1 },
    { ...mulch, sowing_start_days: 731 },
    // The last day is not before the day a sowing waits for.
    { ...mulch, start_days: 5, sowing_start_days: 30, end_days: 20 },
    // Mulch is laid once and spreads no product.
    { ...mulch, repeat_days: 7 },
    { ...mulch, product_category_id: category },
  ])
    await rejectsWith(addRule(owner, { name: 'Refused', ...values }), '23514');
});

test('a care done in two names its second step and when it comes: its days later, or as the season ends', async () => {
  const owner = { crop_id: crop };
  const cover = { kind: 'protection', name: 'Cover', start_days: 0, then_name: 'Uncover' };
  await addRule(owner, { ...cover, then_days: 10 });
  await addRule(owner, { kind: 'protection', name: 'Net', start_month: 7, end_month: 8, then_name: 'Take it down' });
  for (const values of [
    // A day without the step it is for, and a step with no day and no season to end.
    { kind: 'protection', start_days: 0, then_days: 10 },
    { ...cover },
    // A first step with no day of its own.
    { kind: 'protection', then_name: 'Uncover', then_days: 10 },
    { ...cover, then_days: 0 },
    { ...cover, then_days: 731 },
    { ...cover, then_days: 10, repeat_days: 7 },
    { ...cover, then_days: 10, then_name: ' ' },
    { kind: 'mulch', mulch_advice: 'advised', start_days: 1, then_name: 'Lift it', then_days: 10 },
  ])
    await rejectsWith(addRule(owner, { name: 'Refused', ...values }), '23514');
});

test('a change to a care rule advances the version of the family, crop or cultivar it describes', async () => {
  const owners = [
    ['plant_families', family, { family_id: family }],
    ['crops', crop, { crop_id: crop }],
    ['plant_cultivars', cultivar, { cultivar_id: cultivar }],
  ];
  for (const [table, id, owner] of owners) {
    const before = await version(table, id);
    const rule = await addRule(owner, { product_category_id: category });
    assert.equal(await version(table, id), before + 1, `${table} after an insert`);
    await db.query("update public.care_rules set notes='Lightly' where id=$1", [rule]);
    assert.equal(await version(table, id), before + 2, `${table} after an update`);
    assert.equal(
      Number((await db.query('select version from public.care_rules where id=$1', [rule])).rows[0].version),
      2,
    );
    await db.query('delete from public.care_rules where id=$1', [rule]);
    assert.equal(await version(table, id), before + 3, `${table} after a removal`);
  }
});

test('a care rule goes with its owner, takes its replacements and its translations with it, and keeps its category', async () => {
  const familyRule = await addRule({ family_id: family });
  const replacement = await addRule({ cultivar_id: cultivar, replaces_id: familyRule, product_category_id: category });
  await db.query(
    `insert into public.catalogue_translations(entity, entry_id, locale, fields, source_fields, source_version)
    values('care_rules', $1, 'it', '{"name":"Sarchia tra le file","condition_notes":"Dopo la pioggia"}',
      '{"name":"Hoe between the rows","notes":"","condition_notes":""}', 1)`,
    [replacement],
  );
  const entry = (
    await db.query('select label, source, context from public.catalogue_translation_entries where entry_id=$1', [
      replacement,
    ])
  ).rows[0];
  assert.equal(entry.label, 'Tomato · Datterino · Hoe between the rows');
  assert.deepEqual(entry.source, { name: 'Hoe between the rows', notes: '', condition_notes: '', then_name: null });
  assert.deepEqual(entry.context, { family_id: null, crop_id: crop, cultivar_id: cultivar });
  await rejectsWith(db.query('delete from public.product_categories where id=$1', [category]), '23503');

  await db.query('delete from public.care_rules where id=$1', [familyRule]);
  assert.equal((await db.query('select id from public.care_rules')).rows.length, 0);
  assert.equal(
    (await db.query("select 1 from public.catalogue_translations where entity='care_rules'")).rows.length,
    0,
  );

  await addRule({ cultivar_id: cultivar });
  await addRule({ crop_id: crop });
  await db.query('delete from public.plant_cultivars where id=$1', [cultivar]);
  await db.query('delete from public.crops where id=$1', [crop]);
  assert.equal((await db.query('select id from public.care_rules')).rows.length, 0);
});

const cultivarKeys = [
  'name',
  'notes',
  'plant_spacing_cm',
  'row_spacing_cm',
  'border_distance_cm',
  'living_mulch_enabled',
];

// Saves the crop editor of the crop, or of its cultivar when `cultivarId` is given, with `changes` to its rows.
async function save(changes, { cultivarId = null, details = {} } = {}) {
  const table = cultivarId ? 'plant_cultivars' : 'crops';
  const entry = (await db.query(`select * from public.${table} where id=$1`, [cultivarId ?? crop])).rows[0];
  const keys = cultivarId ? cultivarKeys : [...cultivarKeys, 'family_id', 'scientific_name'];
  const saved = await db.query('select public.save_crop($1,$2,$3,$4,$5,$6) as answer', [
    crop,
    cultivarId,
    entry.version,
    await version('crops', crop),
    { ...Object.fromEntries(keys.map((key) => [key, entry[key]])), ...details },
    JSON.stringify(changes),
  ]);
  return saved.rows[0].answer;
}

// A care rule as the editor sends it, and the change that carries it.
const sent = (owner, values = {}) => ({
  family_id: null,
  crop_id: null,
  cultivar_id: null,
  replaces_id: null,
  applies: true,
  kind: 'feeding',
  name: 'Top dressing',
  notes: '',
  condition_notes: '',
  start_days: null,
  repeat_days: null,
  end_days: null,
  start_month: null,
  end_month: null,
  product_category_id: null,
  source_url: '',
  mulch_advice: null,
  mulch_form: null,
  sowing_start_days: null,
  then_name: null,
  then_days: null,
  ...owner,
  ...values,
});

const change = (details, extra = {}) => ({
  table: 'care_rules',
  id: null,
  version: null,
  details,
  remove: false,
  windows: [],
  ...extra,
});

const rules = async () =>
  (await db.query('select * from public.care_rules order by name, created_at')).rows.map((row) => ({
    ...row,
    version: Number(row.version),
  }));

test('the crop editor saves a rule of its own, its version of a family rule and a rule it leaves out, for a crop and for a cultivar', async () => {
  const familyRule = await addRule({ family_id: family });
  await db.as(admin);
  const inherited = { source_id: familyRule, source_version: 1 };
  const own = sent(
    { crop_id: crop },
    { start_days: 21, repeat_days: 21, product_category_id: category, source_url: 'https://example.test/tomato' },
  );
  const version = sent({ crop_id: crop }, { replaces_id: familyRule, kind: 'plant_work', name: 'Hoe often' });
  const answer = await save([change(own), change(version, inherited)]);
  assert.equal(answer.rows.length, 2);
  const [written] = answer.rows;
  const saved = await rules();
  assert.deepEqual(
    saved.map((rule) => [rule.name, rule.crop_id, rule.replaces_id, rule.start_days, rule.source_url]),
    [
      ['Hoe between the rows', null, null, null, ''],
      ['Hoe often', crop, familyRule, null, ''],
      ['Top dressing', crop, null, 21, 'https://example.test/tomato'],
    ],
  );

  // The crop changes its own rule at the version the save answered, and takes it away.
  const changed = await save([change({ ...own, repeat_days: 14 }, written)]);
  assert.deepEqual(changed.rows, [{ id: written.id, version: 2 }]);
  // The cultivar leaves the family's rule out, over what its crop made of it.
  const left = sent(
    { cultivar_id: cultivar },
    { replaces_id: familyRule, applies: false, kind: 'plant_work', name: 'Hoe between the rows' },
  );
  await save([change(left, inherited)], { cultivarId: cultivar });
  assert.equal((await rules()).filter((rule) => rule.cultivar_id === cultivar && !rule.applies).length, 1);
  const removed = await save([change(own, { id: written.id, version: 2, remove: true })]);
  assert.deepEqual(removed.rows, [null]);
  assert.equal((await rules()).length, 3);

  // A rule left out has no text to translate: the list of entries leaves it out.
  await db.as(null);
  assert.deepEqual(
    (
      await db.query("select label from public.catalogue_translation_entries where entity='care_rules' order by 1")
    ).rows.map((row) => row.label),
    ['Solanaceae · Hoe between the rows', 'Tomato · Hoe often'],
  );
});

test('a save writes the care rules of its own entry only, on the inherited rule it was shown', async () => {
  const familyRule = await addRule({ family_id: family });
  const cultivarRule = await addRule({ cultivar_id: cultivar });
  const other = (await db.query("insert into public.crops(name,family_id) values('Pepper',$1) returning id", [family]))
    .rows[0].id;
  await db.as(reader);
  await rejectsWith(save([change(sent({ crop_id: crop }))]), '42501');
  await db.as(admin);
  for (const owner of [{ crop_id: other }, { family_id: family }, { cultivar_id: cultivar }])
    await rejectsWith(save([change(sent(owner))]), '23514');
  await rejectsWith(save([change(sent({ crop_id: crop }))], { cultivarId: cultivar }), '23514');
  // A rule of the family, or of the cultivar, is not the crop's to change or to remove.
  await rejectsWith(save([change(sent({ crop_id: crop }), { id: familyRule, version: 1 })]), '23514');
  await rejectsWith(save([change(sent({ crop_id: crop }), { id: cultivarRule, version: 1, remove: true })]), '23514');
  const version = sent({ crop_id: crop }, { replaces_id: familyRule });
  await rejectsWith(save([change(version, { source_id: familyRule, source_version: 2 })]), '40001');
  const { source_url: _, ...short } = sent({ crop_id: crop });
  await rejectsWith(save([change(short)]), '22023');
  await rejectsWith(save([change({ ...sent({ crop_id: crop }), source_url: 'javascript:alert(1)' })]), '23514');
  assert.equal((await rules()).length, 2);
});

test('a rule replaces only a rule its owner inherits, and keeps its owner and the rule it replaces', async () => {
  const id = async (sql, params) => (await db.query(sql, params)).rows[0].id;
  const otherFamily = await id("insert into public.plant_families(name) values('Cucurbitaceae') returning id");
  const otherCrop = await id("insert into public.crops(name,family_id) values('Pepper',$1) returning id", [family]);
  const familyRule = await addRule({ family_id: family });
  const cropRule = await addRule({ crop_id: crop });
  const replacement = await addRule({ crop_id: crop, replaces_id: familyRule });
  await addRule({ cultivar_id: cultivar, replaces_id: cropRule });

  await rejectsWith(addRule({ crop_id: crop, replaces_id: await addRule({ family_id: otherFamily }) }), '23514');
  await rejectsWith(addRule({ cultivar_id: cultivar, replaces_id: await addRule({ crop_id: otherCrop }) }), '23514');
  // A crop replaces nothing of its own, and nothing replaces a replacement.
  await rejectsWith(addRule({ crop_id: crop, replaces_id: cropRule }), '23514');
  await rejectsWith(addRule({ cultivar_id: cultivar, replaces_id: replacement }), '23514');

  await rejectsWith(db.query('update public.care_rules set crop_id=$1 where id=$2', [otherCrop, cropRule]), '23514');
  await rejectsWith(db.query('update public.care_rules set replaces_id=null where id=$1', [replacement]), '23514');
  await db.query("update public.care_rules set name='Hoe lightly' where id=$1", [replacement]);
});

test('a crop that changes family, and a cultivar that changes crop, lose what they replaced of the rules they leave', async () => {
  const id = async (sql, params) => (await db.query(sql, params)).rows[0].id;
  const otherFamily = await id("insert into public.plant_families(name) values('Cucurbitaceae') returning id");
  const otherCrop = await id("insert into public.crops(name,family_id) values('Courgette',$1) returning id", [
    otherFamily,
  ]);
  const familyRule = await addRule({ family_id: family });
  const cropRule = await addRule({ crop_id: crop, name: 'Top dressing' });
  await addRule({ crop_id: crop, replaces_id: familyRule, name: 'Crop version' });
  await addRule({ cultivar_id: cultivar, replaces_id: familyRule, applies: false, name: 'Cultivar leaves out' });
  await addRule({ cultivar_id: cultivar, replaces_id: cropRule, name: 'Cultivar version' });
  await addRule({ cultivar_id: cultivar, name: 'Cultivar rule' });
  const names = async () => (await rules()).map((rule) => rule.name).sort();

  // An administrator's client writes the family of a crop directly.
  await db.as(admin);
  await db.query('update public.crops set name=$1 where id=$2', ['Tomatoes', crop]);
  assert.equal((await names()).length, 6);
  await db.query('update public.crops set family_id=$1 where id=$2', [otherFamily, crop]);
  assert.deepEqual(await names(), ['Cultivar rule', 'Cultivar version', 'Hoe between the rows', 'Top dressing']);
  await db.query('update public.plant_cultivars set crop_id=$1 where id=$2', [otherCrop, cultivar]);
  assert.deepEqual(await names(), ['Cultivar rule', 'Hoe between the rows', 'Top dressing']);
});

test('an entry’s own version of an inherited rule keeps the translations of the words it did not change', async () => {
  const familyRule = await addRule({ family_id: family }, { notes: 'Hoe lightly.' });
  await db.query(
    `insert into public.catalogue_translations(entity, entry_id, locale, fields, source_fields, source_version)
    values('care_rules', $1, 'it', '{"name":"Sarchia tra le file","notes":"Sarchia leggermente."}',
      '{"name":"Hoe between the rows","notes":"Hoe lightly.","condition_notes":""}', 1)`,
    [familyRule],
  );
  await db.as(admin);
  const inherited = { source_id: familyRule, source_version: 1 };
  const kept = sent({ crop_id: crop }, { replaces_id: familyRule, kind: 'plant_work', name: 'Hoe between the rows' });
  const { rows } = await save([change({ ...kept, notes: 'Hoe often.', repeat_days: 10 }, inherited)]);
  const translations = async (id) =>
    (
      await db.query(
        "select locale, fields, source_fields, source_version from public.catalogue_translations where entity='care_rules' and entry_id=$1",
        [id],
      )
    ).rows;
  assert.deepEqual(await translations(rows[0].id), [
    {
      locale: 'it',
      fields: { name: 'Sarchia tra le file' },
      source_fields: { name: 'Hoe between the rows', notes: 'Hoe often.', condition_notes: '', then_name: null },
      source_version: 1,
    },
  ]);
  // A rule left out has no words to read, and one with every word changed starts without a translation.
  const left = sent(
    { cultivar_id: cultivar },
    { replaces_id: familyRule, applies: false, name: 'Hoe between the rows' },
  );
  const leftRows = await save([change(left, inherited)], { cultivarId: cultivar });
  assert.deepEqual(await translations(leftRows.rows[0].id), []);
});

// Saves the family's form with `changes` to its care rules, at the family's version or at `version`.
async function saveFamily(changes, { details = {}, version: expected, request = null } = {}) {
  const entry = (await db.query('select * from public.plant_families where id=$1', [family])).rows[0];
  const keys = ['name', 'notes', 'plant_spacing_cm', 'row_spacing_cm', 'green_manure_note'];
  const sent = [
    family,
    expected ?? entry.version,
    { ...Object.fromEntries(keys.map((key) => [key, entry[key]])), ...details },
    JSON.stringify(changes),
  ];
  const saved = await db.query('select public.save_family($1,$2,$3,$4,$5) as answer', [...sent, request]);
  return saved.rows[0].answer;
}

const familyChange = (details, extra = {}) => ({ id: null, version: null, details, remove: false, ...extra });

test('a family’s form saves the family and its care rules together: added, changed and removed', async () => {
  const removed = await addRule({ family_id: family }, { name: 'Old rule' });
  await db.as(admin);
  const before = await version('plant_families', family);
  const rule = sent({ family_id: family }, { start_days: 15, repeat_days: 15 });
  const answer = await saveFamily(
    [familyChange(sent({ family_id: family }), { id: removed, version: 1, remove: true }), familyChange(rule)],
    { details: { notes: 'Thirsty plants.' } },
  );
  assert.deepEqual(answer.rows[0], null);
  assert.equal(answer.rows[1].version, 1);
  // The family is answered as saved last: its own change, then one for each rule.
  assert.deepEqual(answer.family, {
    id: family,
    name: 'Solanaceae',
    notes: 'Thirsty plants.',
    plant_spacing_cm: null,
    row_spacing_cm: null,
    green_manure_note: false,
    version: before + 3,
  });
  assert.deepEqual(
    (await rules()).map((item) => [item.id, item.family_id, item.name, item.start_days]),
    [[answer.rows[1].id, family, 'Top dressing', 15]],
  );

  const changed = await saveFamily([familyChange({ ...rule, repeat_days: 10 }, answer.rows[1])]);
  assert.deepEqual(changed.rows, [{ id: answer.rows[1].id, version: 2 }]);
  assert.equal((await rules())[0].repeat_days, 10);
});

test('a family’s form saves whether its green manure is noted before its own crops, and always says it', async () => {
  await db.as(admin);
  const noted = async () =>
    (await db.query('select green_manure_note from public.plant_families where id=$1', [family])).rows[0]
      .green_manure_note;
  assert.equal(await noted(), false);
  const on = await saveFamily([], { details: { green_manure_note: true } });
  assert.equal(on.family.green_manure_note, true);
  assert.equal(await noted(), true);
  // A save of the other fields sends it as it is, and it stays.
  const kept = await saveFamily([], { details: { notes: 'Hungry plants.' } });
  assert.equal(kept.family.green_manure_note, true);
  const off = await saveFamily([], { details: { green_manure_note: false } });
  assert.equal(off.family.green_manure_note, false);
  await rejectsWith(saveFamily([], { details: { green_manure_note: null } }), '23502');
  await rejectsWith(saveFamily([], { details: { green_manure_note: undefined } }), '22023');
  assert.equal(await noted(), false);
});

test('a family’s form sent again under its request writes nothing twice and is answered the same', async () => {
  await db.as(admin);
  const loaded = await version('plant_families', family);
  const request = crypto.randomUUID();
  const press = [[familyChange(sent({ family_id: family }))], { version: loaded, request }];
  const first = await saveFamily(...press);
  assert.deepEqual(await saveFamily(...press), first);
  assert.equal((await rules()).length, 1);
  // The same request with other content is not the same request, and another request finds the family changed.
  const other = [familyChange(sent({ family_id: family }, { name: 'Another care' }))];
  await rejectsWith(saveFamily(other, { version: loaded, request }), '22023');
  await rejectsWith(saveFamily(...press.with(1, { version: loaded, request: crypto.randomUUID() })), '40001');
  await rejectsWith(saveFamily(press[0], { version: loaded }), '40001');
});

test('a family’s form writes its own rules only, at the versions it read, and all or nothing', async () => {
  const id = async (sql, params) => (await db.query(sql, params)).rows[0].id;
  const otherFamily = await id("insert into public.plant_families(name) values('Cucurbitaceae') returning id");
  const familyRule = await addRule({ family_id: family });
  const cropRule = await addRule({ crop_id: crop });
  const otherRule = await addRule({ family_id: otherFamily });
  const own = sent({ family_id: family });
  await db.as(reader);
  await rejectsWith(saveFamily([familyChange(own)]), '42501');
  await db.as(admin);
  for (const owner of [{ family_id: otherFamily }, { crop_id: crop }, { cultivar_id: cultivar }])
    await rejectsWith(saveFamily([familyChange(sent(owner))]), '23514');
  // A family has nothing above it: it replaces no rule and leaves none out.
  await rejectsWith(saveFamily([familyChange({ ...own, replaces_id: cropRule })]), '23514');
  await rejectsWith(saveFamily([familyChange({ ...own, applies: false })]), '23514');
  for (const other of [cropRule, otherRule])
    await rejectsWith(saveFamily([familyChange(own, { id: other, version: 1 })]), '23514');
  await rejectsWith(saveFamily([familyChange(own, { id: familyRule, version: 2 })]), '40001');
  await rejectsWith(saveFamily([familyChange(own, { id: crypto.randomUUID(), version: 1 })]), 'P0002');
  await rejectsWith(saveFamily([familyChange(own, { remove: true })]), '22023');
  const { name: _, ...short } = own;
  await rejectsWith(saveFamily([familyChange(short)]), '22023');
  await rejectsWith(saveFamily([], { details: { scientific_name: 'Solanum' } }), '22023');
  await rejectsWith(saveFamily([], { version: 99 }), '40001');

  // A rule that is refused takes the family's own change back with it.
  await rejectsWith(
    saveFamily([familyChange({ ...own, start_days: -1 })], { details: { name: 'Nightshades' } }),
    '23514',
  );
  await db.as(null);
  assert.equal(
    (await db.query('select name from public.plant_families where id=$1', [family])).rows[0].name,
    'Solanaceae',
  );
  assert.equal((await rules()).length, 3);
});
