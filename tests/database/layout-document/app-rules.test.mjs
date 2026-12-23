/*
 * Layout rules the app and the database each write down: the key of a crop choice, the fields of
 * an area, the composter checks and the seedbed links. Every case runs through both sides, which must give the same answer.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../../support/database.mjs';
import { areaPlan, broadcast, mixture, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const app = await loadModule('tests/database/layout-document/app-rules-modules.ts', 'layout-app-rules');
let db;

before(async () => {
  db = await createDatabase();
});

after(async () => {
  await db.close();
  cleanupModules();
});

// The functions are internal, so these checks run as the superuser. An undefined value is
// a missing field, which reaches SQL as null.
const server = async (call, ...values) =>
  (
    await db.query(
      `select private.${call} as answer`,
      values.map((value) => (value === undefined ? null : JSON.stringify(value))),
    )
  ).rows[0].answer;

test('the app and the database build the same key for a crop choice', async () => {
  for (const crop of [{ id: 'tomato' }, { id: 'tomato', cultivarId: 'san-marzano' }])
    assert.equal(await server('seedbed_crop_key($1)', crop), app.cropSelectionKey(crop), JSON.stringify(crop));
});

const bed = { id: 'bed-a', xCm: 100, yCm: 100, widthCm: 100, lengthCm: 200 };
const composterId = '0f0e2a52-6d43-4c2b-9d6e-4c1d2f3a4b5c';
const cube = { id: composterId, name: 'Compost', shape: 'cube', sideCm: 50, xCm: 0, yCm: 0 };

const cylinder = {
  id: 'a1b2c3d4-0000-4000-8000-000000000001',
  name: 'Barrel',
  shape: 'cylinder',
  radiusCm: 25,
  heightCm: 90,
  xCm: 300,
  yCm: 0,
};

// Each case: what it shows, the composters, and whether both sides accept them.
const composters = [
  ['no composters at all', undefined, true],
  ['a cube and a cylinder clear of the bed', [cube, cylinder], true],
  ['a composter touching the bed', [{ ...cube, xCm: 50, yCm: 100 }], true],
  ['a composter at a negative grid position', [{ ...cube, xCm: -50, yCm: -50 }], true],
  ['a name of 100 characters', [{ ...cube, name: 'x'.repeat(100) }], true],
  ['the smallest cylinder', [{ ...cylinder, radiusCm: 2.5, heightCm: 1 }], true],
  ['composters that are not a list', { cube }, false],
  ['an id that is not a lowercase uuid', [{ ...cube, id: composterId.toUpperCase() }], false],
  ['an id that is not a uuid', [{ ...cube, id: 'compost' }], false],
  ['the same id twice', [cube, { ...cylinder, id: composterId }], false],
  ['the id of a bed', [{ ...cube, id: bed.id }], false],
  ['a blank name', [{ ...cube, name: '  ' }], false],
  ['a name of 101 characters', [{ ...cube, name: 'x'.repeat(101) }], false],
  ['a composter over the bed', [{ ...cube, xCm: 75, yCm: 100 }], false],
  ['two composters over each other', [cube, { ...cylinder, xCm: 25, yCm: 25 }], false],
  ['a position off the 5 cm grid', [{ ...cube, xCm: 2 }], false],
  ['a position written as text', [{ ...cube, xCm: '0' }], false],
  ['a cube smaller than the grid', [{ ...cube, sideCm: 3 }], false],
  ['a cube off the grid', [{ ...cube, sideCm: 52 }], false],
  ['a cylinder with no height', [{ ...cylinder, heightCm: 0 }], false],
  ['a cylinder with a fractional height', [{ ...cylinder, heightCm: 1.5 }], false],
  ['an unknown shape', [{ ...cube, shape: 'sphere' }], false],
];

test('the app and the database accept the same composters', async () => {
  const disagreements = [];
  for (const [what, layout, accepted] of composters) {
    const answers = {
      app: app.validateComposters(layout, [bed]) === null,
      database: await server('valid_composters(1000, 1000, $1, $2)', [bed], layout),
    };
    if (answers.app !== accepted || answers.database !== accepted) disagreements.push({ what, accepted, ...answers });
  }
  assert.deepEqual(disagreements, []);
});

const link = { bedId: 'bed-a', areaId: 'area-a', cropKey: 'tomato', transplantOnly: true };

// Each case: what it shows, the links, and whether both sides accept them.
const links = [
  ['a link for transplanting', [link], true],
  ['a link the planner also sows', [{ ...link, sowingManagedInPlanner: true }], true],
  ['links to two crops of one area', [link, { ...link, cropKey: 'basil' }], true],
  ['a link without the transplanting mark', [{ bedId: 'bed-a', areaId: 'area-a', cropKey: 'tomato' }], false],
  ['a link not for transplanting', [{ ...link, transplantOnly: false }], false],
  ['a planner mark written as text', [{ ...link, sowingManagedInPlanner: 'yes' }], false],
  ['a planner mark set to false', [{ ...link, sowingManagedInPlanner: false }], false],
  ['the same link twice', [link, { ...link }], false],
];

test('the app and the database accept the same seedbed links', async () => {
  const disagreements = [];
  for (const [what, value, accepted] of links) {
    const seedbed = { links: value, manual: [] };
    const answers = {
      app: app.validDraftSeedbed(seedbed),
      database: await server('valid_draft_seedbed($1)', seedbed),
    };
    if (answers.app !== accepted || answers.database !== accepted) disagreements.push({ what, accepted, ...answers });
  }
  assert.deepEqual(disagreements, []);
});

// Each kind of area with every field it may have.
const fullAreas = {
  'a rows area': rows({
    clearancesCm: { top: 15, right: 15, bottom: 15, left: 15 },
    occupiedPlantPositions: ['0:0:0'],
  }),
  'a sown crop': broadcast({ purpose: 'crop', sowing: { kind: 'crop', crop: { ...snapshot } } }),
  'a sown mixture': broadcast({ sowing: { kind: 'mixture', mixture: mixture() } }),
  'prepared ground': unplanted({ prepared: true }),
};

const ground = { ...bed, name: 'Bed' };

async function areaAnswers(area) {
  const plan = areaPlan(area);
  return {
    app: app.validateAreaPlan(plan, ground) === null,
    database: await server('valid_area_plans($1)', [{ ...ground, areaPlan: plan }]),
  };
}

test('the app and the database accept every field an area may have', async () => {
  for (const [what, area] of Object.entries(fullAreas))
    assert.deepEqual(await areaAnswers(area), { app: true, database: true }, what);
});

test(
  'the app and the database refuse a field an area does not have',
  { todo: 'red: a field the app does not know is kept in a saved garden (Stage 9)' },
  async () => {
    const refused = { app: false, database: false };
    for (const [what, area] of Object.entries(fullAreas))
      assert.deepEqual(await areaAnswers({ ...area, colour: 'red' }), refused, what);
    // A field of another kind of area is as unknown.
    assert.deepEqual(await areaAnswers(rows({ prepared: true })), refused, 'rows with the mark of prepared ground');
    assert.deepEqual(await areaAnswers(unplanted({ prepared: true, density: 5 })), refused, 'ground with a density');
    const sowing = { kind: 'mixture', mixture: mixture(), crop: { ...snapshot } };
    assert.deepEqual(await areaAnswers(broadcast({ sowing })), refused, 'a mixture sown with a crop');
  },
);

test(
  'the app and the database refuse a field a seedbed link does not have',
  { todo: 'red: a field the app does not know is kept in a saved garden (Stage 9)' },
  async () => {
    const seedbed = { links: [{ ...link, colour: 'red' }], manual: [] };
    assert.equal(app.validDraftSeedbed(seedbed), false);
    assert.equal(await server('valid_draft_seedbed($1)', seedbed), false);
  },
);
