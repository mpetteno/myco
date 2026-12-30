/*
 * The care rules that come with the repository, db/care-rules.json, and the loader that writes a
 * care file into a catalogue: every rule once for each of its owners, with Italian wording made
 * from the text it has, and a second load that changes only what the file changed.
 * See docs/catalogues.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { careFileProblems, loadCareRules } from '../../../scripts/data/care-rules.mjs';
import { createDatabase, databaseCopies } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const file = JSON.parse(await readFile(new URL('../../../db/care-rules.json', import.meta.url), 'utf8'));
const families = [...new Set(file.rules.flatMap((rule) => (rule.family ? [rule.family] : [])))];
const crops = [...new Set(file.rules.flatMap((rule) => rule.crops ?? []))];
const rowCount = file.rules.reduce((count, rule) => count + (rule.crops?.length ?? 1), 0);

// The pages a rule of the file can name as its source: a crop's page on OrtoMio, a guide of Orto Da Coltivare.
const sources = /^https:\/\/www\.(ortomio\.it\/piante-da-orto|ortodacoltivare\.it\/coltivare)\//;

// A catalogue with the families, crops and product categories the file names; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase();
  await seedCatalogue(db);
  for (const name of [...families, 'Other family'])
    await db.query('insert into public.plant_families(name) values($1)', [name]);
  for (const name of crops) {
    await db.query(
      `insert into public.crops(name,family_id,plant_spacing_cm,row_spacing_cm,living_mulch_enabled)
       select $1,id,30,40,false from public.plant_families where name='Other family'`,
      [name],
    );
  }
  return { db };
});

const rows = async (db, sql, params) => (await db.query(sql, params)).rows;
const load = (db, contents = file) => loadCareRules((sql, params) => db.query(sql, params), contents);

const stale = (db) =>
  rows(
    db,
    `select e.label from public.catalogue_translation_entries e
     left join public.catalogue_translations t on t.entity = e.entity and t.entry_id = e.entry_id and t.locale = 'it'
     where e.entity = 'care_rules'
       and (t.entry_id is null or t.source_version <> e.source_version or t.source_fields <> e.source)`,
  );

test('the care file of the repository can be loaded, and each rule says where it comes from in both languages', () => {
  assert.deepEqual(careFileProblems(file), []);
  for (const rule of file.rules) {
    assert.match(rule.source, sources, rule.name);
    assert.ok(rule.notes && rule.it.notes, `${rule.name} is explained in both languages`);
    assert.equal(Boolean(rule.condition), Boolean(rule.it.condition), `${rule.name}: the condition in both languages`);
    assert.doesNotMatch(Object.values(rule.it).join(' '), /'|cultivar/, `${rule.name}: Italian wording`);
  }
});

test('the mulch rules of the file advise a sheet before a planting or a loose mulch after it, and say when the sources disagree', async () => {
  const { db } = await setup();
  await load(db);
  // Whether to mulch, laid as what, the days after a transplant and after a sowing, and the months.
  const said = async (crop) =>
    (
      await rows(
        db,
        `select r.mulch_advice, r.mulch_form, r.start_days, r.sowing_start_days, r.start_month, r.end_month
         from public.care_rules r join public.crops crop on crop.id = r.crop_id
         where crop.name = $1 and r.kind = 'mulch' order by r.mulch_form desc nulls last`,
        [crop],
      )
    ).map((row) => Object.values(row));
  assert.deepEqual(await said('Tomato'), [
    ['advised', 'sheet', null, null, 2, 3],
    ['advised', 'loose', null, null, 6, 8],
  ]);
  assert.deepEqual(await said('Eggplant'), [
    ['advised', 'sheet', null, null, null, null],
    ['optional', 'loose', null, null, 6, 9],
  ]);
  assert.deepEqual(await said('Head lettuce'), [['advised', null, 0, 21, null, null]]);
  assert.deepEqual(await said('Carrot'), [['optional', 'loose', null, 35, null, null]]);
  assert.deepEqual(await said('Garlic'), [['optional', null, null, null, null, null]]);
  assert.deepEqual(await said('Fennel'), [['avoid', null, null, null, null, null]]);
  // A crop is advised a mulch, or told it is better without, never both.
  const both = await rows(
    db,
    `select crop.name from public.care_rules r join public.crops crop on crop.id = r.crop_id where r.kind = 'mulch'
     group by crop.name having bool_or(r.mulch_advice = 'avoid') and bool_or(r.mulch_advice <> 'avoid')`,
  );
  assert.deepEqual(both, []);
  await db.close();
});

test('a catalogue takes every rule once for each owner, with Italian wording, and a second load changes nothing', async () => {
  const { db } = await setup();
  assert.deepEqual(await load(db), { added: rowCount, changed: 0, unchanged: 0 });
  const [{ count }] = await rows(db, 'select count(*)::int as count from public.care_rules');
  assert.equal(count, rowCount);
  assert.deepEqual(await stale(db), []);
  const tomato = await rows(
    db,
    `select r.name, r.start_days, r.repeat_days, c.name as category, t.fields->>'name' as italian
     from public.care_rules r join public.crops crop on crop.id = r.crop_id
     left join public.product_categories c on c.id = r.product_category_id
     join public.catalogue_translations t on t.entity = 'care_rules' and t.entry_id = r.id and t.locale = 'it'
     where crop.name = 'Tomato' and r.kind = 'feeding' and r.repeat_days is not null`,
  );
  assert.deepEqual(tomato, [
    {
      name: 'Top dressing',
      start_days: 21,
      repeat_days: 21,
      category: 'Fertilizer',
      italian: 'Concimazione di copertura',
    },
  ]);
  const onions = await rows(
    db,
    `select crop.name from public.care_rules r join public.crops crop on crop.id = r.crop_id
     where r.name = 'Top dressing' and crop.name like '%onion' order by 1`,
  );
  assert.deepEqual(
    onions.map(({ name }) => name),
    ['Summer onion', 'Winter onion'],
  );
  const [family] = await rows(
    db,
    `select f.version::int as version from public.plant_families f where f.name = 'Brassicaceae'`,
  );
  assert.ok(family.version > 1, 'A family knows that its care changed.');
  assert.deepEqual(await load(db), { added: 0, changed: 0, unchanged: rowCount });
  await db.close();
});

test('a corrected file changes the rule it corrects and its Italian wording, and leaves the others', async () => {
  const { db } = await setup();
  await load(db);
  const corrected = structuredClone(file);
  const rule = corrected.rules.find(({ name, crops: owners }) => name === 'Top dressing' && owners?.includes('Tomato'));
  rule.repeatDays = 28;
  const wording = corrected.rules.find(({ name }) => name === 'Shade net');
  wording.it.notes = 'Stendi una rete.';
  assert.deepEqual(await load(db, corrected), { added: 0, changed: 2, unchanged: rowCount - 2 });
  const [saved] = await rows(
    db,
    `select r.repeat_days, r.version::int as version, t.source_version::int as source_version
     from public.care_rules r join public.crops c on c.id = r.crop_id
     join public.catalogue_translations t on t.entity = 'care_rules' and t.entry_id = r.id
     where c.name = 'Tomato' and r.name = 'Top dressing'`,
  );
  assert.deepEqual(saved, { repeat_days: 28, version: 2, source_version: 2 });
  const [net] = await rows(
    db,
    `select t.fields->>'notes' as notes, t.version::int as version, r.version::int as rule_version
     from public.care_rules r join public.catalogue_translations t on t.entity = 'care_rules' and t.entry_id = r.id
     where r.name = 'Shade net'`,
  );
  assert.deepEqual(net, { notes: 'Stendi una rete.', version: 2, rule_version: 1 });
  assert.deepEqual(await stale(db), []);
  await db.close();
});

test('a rule made in the app is left alone, and a name the catalogue lacks stops the load before anything is written', async () => {
  const { db } = await setup();
  await db.query(
    `insert into public.care_rules(crop_id, kind, name) select id, 'plant_work', 'My own rule'
     from public.crops where name = 'Tomato'`,
  );
  const unknown = structuredClone(file);
  unknown.rules[0].family = 'Nowhere';
  const spread = unknown.rules.findLast(({ kind }) => kind !== 'mulch');
  spread.crops = ['Cabbage', 'No crop'];
  spread.product = 'No category';
  await assert.rejects(load(db, unknown), {
    message: 'The catalogue does not have: family Nowhere, crop No crop, product category No category.',
  });
  assert.equal((await rows(db, 'select count(*)::int as count from public.care_rules'))[0].count, 1);
  await load(db);
  assert.equal((await rows(db, "select name from public.care_rules where name = 'My own rule'")).length, 1);
  await db.close();
});

test('a mulch rule of a file says whether to mulch and how, and no other kind of rule does', async () => {
  const mulch = {
    crops: ['Tomato'],
    kind: 'mulch',
    name: 'Straw mulch',
    notes: 'Lay straw around the plants.',
    it: { name: 'Pacciamatura di paglia', notes: 'Stendi la paglia attorno alle piante.' },
    mulchAdvice: 'advised',
    mulchForm: 'loose',
    startDays: 14,
    sowingStartDays: 30,
    startMonth: 6,
    endMonth: 8,
    source: 'https://example.test/mulch',
  };
  const contents = { ...file, rules: [mulch] };
  assert.deepEqual(careFileProblems(contents), []);
  const { db } = await setup();
  assert.deepEqual(await load(db, contents), { added: 1, changed: 0, unchanged: 0 });
  const [saved] = await rows(
    db,
    "select kind, mulch_advice, mulch_form, start_days, sowing_start_days from public.care_rules where name = 'Straw mulch'",
  );
  assert.deepEqual(saved, {
    kind: 'mulch',
    mulch_advice: 'advised',
    mulch_form: 'loose',
    start_days: 14,
    sowing_start_days: 30,
  });
  // A corrected file changes the rule it already wrote.
  const corrected = { ...file, rules: [{ ...mulch, mulchAdvice: 'optional', sowingStartDays: undefined }] };
  assert.deepEqual(await load(db, corrected), { added: 0, changed: 1, unchanged: 0 });
  assert.deepEqual(await load(db, corrected), { added: 0, changed: 0, unchanged: 1 });
  await db.close();

  assert.deepEqual(
    careFileProblems({
      ...file,
      rules: [
        { ...mulch, mulchAdvice: undefined },
        { ...mulch, name: 'Gravel', mulchAdvice: 'always', mulchForm: 'gravel', repeatDays: 7 },
        { ...mulch, name: 'Feed', kind: 'feeding', sowingStartDays: undefined },
      ],
    }),
    [
      'Rule 1: its mulchAdvice is one of advised, optional, avoid.',
      'Rule 2: its mulchAdvice is one of advised, optional, avoid.',
      'Rule 2: its mulchForm is one of loose, sheet.',
      'Rule 2: a mulch rule has no repeatDays and no product.',
      'Rule 3: only a mulch rule has mulchAdvice.',
      'Rule 3: only a mulch rule has mulchForm.',
    ],
  );
});

test('a care done in two is one rule of a file, with its second step in both languages', async () => {
  const { db } = await setup();
  await load(db);
  // What is put on and taken off again is one care: no rule of the file takes off what another lays.
  const steps = await rows(
    db,
    `select r.name, r.then_name, r.then_days, t.fields->>'then_name' as italian
     from public.care_rules r join public.crops crop on crop.id = r.crop_id
     join public.catalogue_translations t on t.entity = 'care_rules' and t.entry_id = r.id
     where crop.name = 'Tomato' and r.then_name is not null order by r.name`,
  );
  assert.deepEqual(steps, [
    {
      name: 'Cover with white fleece',
      then_name: 'Take the fleece off',
      then_days: 10,
      italian: 'Togli il tessuto non tessuto',
    },
    { name: 'Shade net', then_name: 'Take the shade net down', then_days: null, italian: 'Togli la rete ombreggiante' },
  ]);
  assert.deepEqual(
    file.rules.filter(({ name }) => /^Take the .* (off|down)$/.test(name)),
    [],
  );
  await db.close();

  const [cover] = file.rules.filter((rule) => rule.secondStep?.days);
  assert.deepEqual(
    careFileProblems({
      ...file,
      rules: [
        { ...cover, name: 'No Italian', it: { name: 'Telo' } },
        { ...cover, name: 'No step', secondStep: undefined },
        { ...cover, name: 'Repeats', repeatDays: 7 },
        { ...cover, name: 'No first day', startDays: undefined, startMonth: undefined, endMonth: undefined },
        { ...cover, name: 'No end', secondStep: { name: 'Uncover' }, startMonth: undefined, endMonth: undefined },
      ],
    }),
    [
      'Rule 1: its second step needs a name in both languages.',
      'Rule 2: only a care done in two has it.secondStep.',
      'Rule 3: a mulch or a care that repeats has no second step.',
      'Rule 4: a care done in two has a first day or a season.',
      'Rule 5: its second step needs its days, or a season to end with.',
    ],
  );
});

test('a file that is not a care file, or whose rules lack an owner, a kind or a name, says so', async () => {
  assert.match(careFileProblems({ format: 'myco-catalogue' })[0], /not a care file/);
  assert.match(careFileProblems({ ...file, formatVersion: 2 })[0], /version 1/);
  assert.deepEqual(careFileProblems({ ...file, rules: [] }), ['The file has no rule.']);
  const [first] = file.rules;
  const problems = careFileProblems({
    ...file,
    rules: [
      first,
      { ...first, crops: ['Tomato'] },
      { ...first, family: undefined, kind: 'watering', name: ' ', it: {} },
      first,
    ],
  });
  assert.deepEqual(problems, [
    'Rule 2: name either a family or one or more crops.',
    'Rule 3: name either a family or one or more crops.',
    'Rule 3: its kind is one of feeding, treatment, protection, plant_work, mulch.',
    'Rule 3: it needs a name.',
    'Rule 3: it needs an Italian name.',
    `Rule 4: family ${first.family} already has a rule of this kind and name.`,
  ]);
  const { db } = await setup();
  await assert.rejects(load(db, { ...file, rules: [] }), { message: 'The file has no rule.' });
  await db.close();
});
