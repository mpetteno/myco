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

const sown = (values) => broadcast({ sowing: { kind: 'mixture', mixture: { ...mixture(), ...values } } });

const groundWork = {
  client: (work) => model.validGroundWork(work, false),
  server: (work) => server('valid_ground_work($1, false)', work),
};

const dig = (values = {}) => ({ id: crypto.randomUUID(), type: 'prepare_ground', title: 'Dig', notes: '', ...values });

const workItems = {
  client: (items) => !model.validateWork('', items),
  server: (items) => server('valid_work_items($1)', items),
};

const seedbed = {
  client: (value) => model.validDraftSeedbed(value),
  server: (value) => server('valid_draft_seedbed($1)', value),
};

const plant = { id: 'type-a', name: 'Type A', typeVersion: 1 };
const link = (values) => ({ links: [{ bedId: 'bed-a', areaId: 'area-a', cropKey: 'type-a:', ...values }], manual: [] });

const cases = [
  ['the name of an area', 'MAX_NAME_LENGTH', plans, (n) => [rows({ name: text(n) })]],
  ['the identifier of an area', 'MAX_ID_LENGTH', plans, (n) => [rows({ id: text(n) })]],
  ['the areas of a bed', 'MAX_AREAS', plans, (n) => list(n, (i) => rows({ id: `area-${i}`, xCm: i * 100 }))],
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
        pattern: { kind: 'alternating', entries: list(n, (i) => component(`c${i}`)) },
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
          plant: { ...snapshot, id: `type-${i}`, name: `Type ${i}` },
          percentage: 100 / n,
        })),
      }),
    ],
  ],
  ['the name of a seed mixture', 'MAX_NAME_LENGTH', plans, (n) => [sown({ name: text(n) })]],
  ['the notes of a seed mixture', 'MAX_NOTES_LENGTH', plans, (n) => [sown({ notes: text(n) })]],
  ['the density of a sowing', 'MAX_SOWING_DENSITY', plans, (n) => [broadcast({ density: n })]],
  ['the ground work of a bed', 'MAX_GROUND_WORK_ROWS', groundWork, (n) => list(n, () => dig())],
  ['the title of ground work', 'MAX_TITLE_LENGTH', groundWork, (n) => [dig({ title: text(n) })]],
  ['the notes of ground work', 'MAX_NOTES_LENGTH', groundWork, (n) => [dig({ notes: text(n) })]],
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
  ['the seeds sown by hand', 'MAX_MANUAL_SEEDS', seedbed, (n) => ({ links: [], manual: [{ plant, seeds: n }] })],
  [
    'the name of a crop in the seedbed',
    'MAX_SEEDBED_TEXT_LENGTH',
    seedbed,
    (n) => ({ links: [], manual: [{ plant: { ...plant, name: text(n) }, seeds: 1 }] }),
  ],
  ['the plants a seedbed row is for', 'MAX_PREVIEW_PLANTS', seedbed, (n) => link({ sowTarget: n })],
  ['the seeds a seedbed row sows', 'MAX_DESTINATION_SEEDS', seedbed, (n) => link({ sowCount: n })],
];

for (const [what, constant, side, build] of cases)
  test(`client and database agree on ${what}`, async () => {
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
