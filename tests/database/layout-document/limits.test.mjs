/*
 * The limits the app checks before saving are the limits the database enforces. Each case
 * builds a value from the app's own constant: at the limit both sides accept it, and one
 * past the limit both refuse it. A limit changed on one side only fails here.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../../support/database.mjs';
import { areaPlan, bed, broadcast, mixture, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { component, patternArea } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/database/layout-document/limits-modules.ts', 'limits-db');
let db;

before(async () => {
  db = await createDatabase();
});

after(async () => {
  await db.close();
  cleanupModules();
});

// The validators are internal, so these checks run as the superuser.
const server = async (call, ...values) =>
  (
    await db.query(
      `select private.${call} as valid`,
      values.map((value) => JSON.stringify(value)),
    )
  ).rows[0].valid;

const text = (length) => 'x'.repeat(length);
const list = (length, item) => Array.from({ length }, (_, index) => item(index));

// A wide bed, so that many areas stand side by side.
const wideBed = { ...bed, widthCm: 2000 };

const plans = {
  client: (areas) => !model.validateAreaPlan(areaPlan(...areas), wideBed),
  server: (areas) => server('valid_area_plans($1)', [{ ...wideBed, areaPlan: areaPlan(...areas) }]),
};

// A bed just wide enough for so many rows of one plant each.
const rowsOfOne = (rowCount) => {
  const size = { widthCm: 5 * (rowCount - 1) + 30, lengthCm: 30 };
  const area = patternArea('single', { ...size, rowDirection: 'length', rowCount, rowSpacingCm: 5 });
  return { ...bed, ...size, areaPlan: areaPlan(area) };
};

const plantRows = {
  client: (count) => !model.validateAreaPlan(rowsOfOne(count).areaPlan, rowsOfOne(count)),
  server: (count) => server('valid_area_plans($1)', [rowsOfOne(count)]),
};

const sown = (values) => broadcast({ sowing: { kind: 'mixture', mixture: { ...mixture(), ...values } } });

const workItems = {
  client: (items) => !model.validateWork('', items),
  server: (items) => server('valid_work_items($1)', items),
};

const seedbed = {
  client: (value) => model.validDraftSeedbed(value),
  server: (value) => server('valid_draft_seedbed($1)', value),
};

const gardens = {
  client: (beds) => !model.validateGarden({ name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds }),
  server: (beds) => server('valid_scene($1)', { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds }),
};

const documents = {
  client: (garden) => !model.validateGarden(garden),
  server: (garden) => server('valid_scene($1)', garden),
};

const document = (values) => ({ name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [], ...values });

const composter = {
  id: '00000000-0000-4000-8000-00000000000a',
  name: 'Rear composter',
  shape: 'cube',
  sideCm: 60,
  xCm: 0,
  yCm: 0,
};

// Whether the database takes a row or refuses it by a check; what it writes is taken back.
const takes = (insert) =>
  db.transaction(async (transaction) => {
    const accepted = await insert(transaction).then(
      () => true,
      (problem) => {
        if (problem.code !== '23514') throw problem;
        return false;
      },
    );
    await transaction.rollback();
    return accepted;
  });

const locations = {
  client: (location) => model.validGardenLocation(location),
  server: (location) =>
    takes(async (transaction) => {
      const user = '00000000-0000-4000-8000-00000000000b';
      await transaction.query(
        `with profile as (insert into public.calendar_profiles(name, code) values ('Limits', 'limits') returning id)
         insert into public.calendar_coverage(calendar_profile_id, country_code, region_code)
         select id, 'IT', 'IT-25' from profile`,
      );
      await transaction.query('insert into auth.users(id, email) values ($1, $2)', [user, 'limits@example.test']);
      await transaction.query(
        'insert into public.gardens(owner_id, name, width_cm, length_cm, location) values ($1, $2, 500, 500, $3)',
        [user, 'Garden', JSON.stringify(location)],
      );
    }),
};

const region = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };

const scientificNames = {
  client: (scientificName) =>
    !model.validateCropDetails({
      name: 'Type A',
      notes: '',
      familyId: 'family',
      scientificName,
      plantSpacingCm: null,
      rowSpacingCm: null,
      borderDistanceCm: 15,
    }),
  server: (scientificName) =>
    takes(async (transaction) => {
      const { rows: families } = await transaction.query(
        "insert into public.plant_families(name) values ('Family of the limits') returning id",
      );
      await transaction.query('insert into public.crops(family_id, name, scientific_name) values ($1, $2, $3)', [
        families[0].id,
        'Type A',
        scientificName,
      ]);
    }),
};

// The formats of a crop, written by a person who edits the catalogue.
const formats = {
  client: (list) =>
    !model.validateCropDetails({
      name: 'Type A',
      notes: '',
      familyId: 'family',
      plantSpacingCm: null,
      rowSpacingCm: null,
      borderDistanceCm: 15,
      formats: list,
    }),
  server: (list) =>
    takes(async (transaction) => {
      const { rows: families } = await transaction.query(
        "insert into public.plant_families(name) values ('Family of the formats') returning id",
      );
      await transaction.query('insert into public.crops(family_id, name, formats) values ($1, $2, $3)', [
        families[0].id,
        'Type A',
        list,
      ]);
    }),
};

const crop = { id: 'type-a', name: 'Type A', typeVersion: 1 };
const link = { bedId: 'bed-a', areaId: 'area-a', cropKey: 'type-a', transplantOnly: true };

const careLink = { ruleId: '11111111-1111-4111-8111-111111111111', cropIds: ['crop'], areaIds: ['area'] };

const careLinks = {
  client: (value) => model.validCareLink(value),
  server: (value) => server('valid_care_link($1)', value),
};

const cases = [
  ['the name of a garden', 'MAX_NAME_LENGTH', documents, (n) => document({ name: text(n) })],
  [
    'the name of a composter',
    'MAX_NAME_LENGTH',
    documents,
    (n) => document({ composters: [{ ...composter, name: text(n) }] }),
  ],
  ['the place of a garden', 'MAX_PLACE_LENGTH', locations, (n) => ({ ...region, displayName: text(n) })],
  ['the city of a garden', 'MAX_NAME_LENGTH', locations, (n) => ({ ...region, city: text(n) })],
  ['the scientific name of a crop', 'MAX_SCIENTIFIC_NAME_LENGTH', scientificNames, (n) => text(n)],
  ['the formats of a crop', 'MAX_FORMATS', formats, (n) => list(n, (i) => `Format ${i}`)],
  ['the name of a format', 'MAX_NAME_LENGTH', formats, (n) => [text(n)]],
  ['the format of a planted crop', 'MAX_NAME_LENGTH', plans, (n) => [rows({ crop: { ...snapshot, format: text(n) } })]],
  [
    'the format of a sown crop',
    'MAX_NAME_LENGTH',
    plans,
    (n) => [broadcast({ purpose: 'crop', sowing: { kind: 'crop', crop: { ...snapshot, format: text(n) } } })],
  ],
  ['the name of a bed', 'MAX_NAME_LENGTH', gardens, (n) => [{ ...bed, name: text(n) }]],
  ['the identifier of a bed', 'MAX_ID_LENGTH', gardens, (n) => [{ ...bed, id: text(n) }]],
  ['the name of an area', 'MAX_NAME_LENGTH', plans, (n) => [rows({ name: text(n) })]],
  ['the identifier of an area', 'MAX_ID_LENGTH', plans, (n) => [rows({ id: text(n) })]],
  ['the plants of a bed', 'MAX_PLANTS_PER_BED', plantRows, (n) => n],
  [
    'the mulch layers of an area',
    'MAX_MULCH_LAYERS',
    plans,
    (n) => [rows({ mulch: list(n, (i) => ({ id: `layer-${i}`, material: { ...straw } })) })],
  ],
  [
    'the crops of a row pattern',
    'MAX_ROW_COMPONENTS',
    plans,
    (n) => [
      // One row for each crop, in an area wide enough for all of them.
      patternArea('alternating', {
        rowCount: n,
        widthCm: 600,
        pattern: { kind: 'alternating', components: list(n, (i) => component(`c${i}`)) },
      }),
    ],
  ],
  [
    'the crops of a seed mixture',
    'MAX_MIXTURE_COMPONENTS',
    plans,
    (n) => [
      sown({
        components: list(n, (i) => ({
          crop: { ...snapshot, id: `type-${i}`, name: `Type ${i}` },
          percentage: 100 / n,
        })),
      }),
    ],
  ],
  ['the name of a seed mixture', 'MAX_NAME_LENGTH', plans, (n) => [sown({ name: text(n) })]],
  ['the notes of a seed mixture', 'MAX_NOTES_LENGTH', plans, (n) => [sown({ notes: text(n) })]],
  ['the density of a sowing', 'MAX_SOWING_DENSITY_G_PER_M2', plans, (n) => [broadcast({ density: n })]],
  [
    'the items of a checklist',
    'MAX_WORK_ITEMS',
    workItems,
    (n) => list(n, (i) => ({ id: `item-${i}`, text: 'Water', done: false })),
  ],
  [
    'the text of a checklist item',
    'MAX_WORK_ITEM_LENGTH',
    workItems,
    (n) => [{ id: 'item', text: text(n), done: false }],
  ],
  [
    'the identifier of a checklist item',
    'MAX_ID_LENGTH',
    workItems,
    (n) => [{ id: text(n), text: 'Water', done: false }],
  ],
  [
    'the crops of a care activity',
    'MAX_CARE_LINK_IDS',
    careLinks,
    (n) => ({ ...careLink, cropIds: list(n, (i) => `crop-${i}`) }),
  ],
  [
    'the areas of a care activity',
    'MAX_CARE_LINK_IDS',
    careLinks,
    (n) => ({ ...careLink, areaIds: list(n, (i) => `area-${i}`) }),
  ],
  ['the seeds sown by hand', 'MAX_MANUAL_SEEDS', seedbed, (n) => ({ links: [], manual: [{ crop, seeds: n }] })],
  [
    'the name of a crop in the seedbed',
    'MAX_ID_LENGTH',
    seedbed,
    (n) => ({ links: [], manual: [{ crop: { ...crop, name: text(n) }, seeds: 1 }] }),
  ],
  [
    'the name of a cultivar in the seedbed',
    'MAX_NAME_LENGTH',
    seedbed,
    (n) => ({
      links: [],
      manual: [{ crop: { ...crop, cultivarId: 'c', cultivarName: text(n), cultivarVersion: 1 }, seeds: 1 }],
    }),
  ],
  [
    'the bed of a seedbed link',
    'MAX_ID_LENGTH',
    seedbed,
    (n) => ({ links: [{ ...link, bedId: text(n) }], manual: [] }),
  ],
  [
    'the crop of a seedbed link',
    'MAX_CROP_KEY_LENGTH',
    seedbed,
    (n) => ({ links: [{ ...link, cropKey: text(n) }], manual: [] }),
  ],
];

// Limits that no check of the app holds, as the forms that write them cannot pass them: the
// database takes a value at the app's constant and refuses one past it.
const material = (more = {}) => ({ id: 'line', kind: 'compost', name: 'Compost', grams: 1000, areaIds: [], ...more });
const amendments = (lines) => server('valid_amendments($1, false)', lines);

const guards = [
  [
    'the materials an activity spreads',
    'MAX_AMENDMENT_LINES',
    amendments,
    (n) => list(n, (i) => material({ id: `line-${i}` })),
  ],
  ['the grams of a material', 'MAX_AMENDMENT_GRAMS', amendments, (n) => [material({ grams: n })]],
  ['the full dose of a material', 'MAX_AMENDMENT_GRAMS', amendments, (n) => [material({ fullDose: n })]],
];

for (const [what, constant, check, build] of guards)
  test(`the database takes ${what} up to the limit the app names`, async () => {
    const limit = model[constant];
    assert.ok(Number.isSafeInteger(limit) && limit > 0, `${constant} is exported as a whole number`);
    assert.equal(await check(build(limit)), true, `the database at ${limit}`);
    assert.equal(await check(build(limit + 1)), false, `the database at ${limit + 1}`);
  });

for (const [what, constant, side, build, todo] of cases)
  test(`client and database agree on ${what}`, { todo }, async () => {
    const limit = model[constant];
    assert.ok(Number.isSafeInteger(limit) && limit > 0, `${constant} is exported as a whole number`);
    for (const [value, accepted] of [
      [limit, true],
      [limit + 1, false],
    ]) {
      assert.equal(side.client(build(value)), accepted, `the app at ${value} (${constant} is ${limit})`);
      assert.equal(await side.server(build(value)), accepted, `the database at ${value} (${constant} is ${limit})`);
    }
  });

test('client and database set no limit to the areas of a bed', async () => {
  const areas = list(60, (i) => rows({ id: `area-${i}`, xCm: i * 100 }));
  const long = { ...bed, widthCm: 6000, areaPlan: areaPlan(...areas) };
  assert.equal(model.validateAreaPlan(long.areaPlan, long), null);
  assert.equal(await server('valid_area_plans($1)', [long]), true);
});
