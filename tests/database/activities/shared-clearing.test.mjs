/*
 * Work on several areas of a bed as one activity: the plants that go from them, whether their area
 * goes too, is emptied or only loses some, and the ground of the areas a layout prepares one by one.
 * It changes the areas it names and no other.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, own;
const { one, user, save, createGarden, latestRecord, review } = activityCalls(() => db);

const many = async (sql, args) => (await db.query(sql, args)).rows;

// One row of three plants.
const planted = (areaId, xCm, values = {}) => ({
  ...patternArea('single', { id: areaId, xCm, widthCm: 50, lengthCm: 100, rowCount: 1 }),
  ...values,
});

const [first, second] = ['0:0:0', '0:0:1'];
const cropKey = planted('a', 0).pattern.crop.id;
const without = (area, ...positions) => ({ ...area, removedPlantPositions: positions });
const bare = (areaId, xCm) => clearedGround(planted(areaId, xCm));
const garden = (...areas) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }] });
const [a, b, c, d] = [planted('a', 0), planted('b', 60), planted('c', 120), planted('d', 180)];

const row = (activityType, areaIds, values = {}) => ({
  activityType,
  plannedDate: '2026-03-03',
  title: `${activityType} ${areaIds}`,
  bedId: bed.id,
  ...(Array.isArray(areaIds) ? { areaIds } : { areaId: areaIds }),
  ...values,
});

const plantsOut = (areaIds, values = {}) => row('planting', areaIds, { plantRemoval: true, ...values });

const schedule = async (plan, rows) => {
  const info = await review(plan);
  const { garden_id: gardenId, id: draftId, version } = plan;
  return many("select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)", [
    gardenId,
    draftId,
    version,
    info.baseId,
    info.baseVersion,
    id(),
    JSON.stringify(rows),
  ]);
};

const complete = async ({ garden_id: gardenId, id: activityId, version }, date) =>
  (
    await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true) as result", [
      gardenId,
      activityId,
      version,
      id(),
      date,
    ])
  ).result.activity;

const undo = ({ garden_id: gardenId, id: activityId, version }) =>
  db.query('select public.undo_garden_activity($1,$2,$3,$4)', [gardenId, activityId, version, id()]);

// Records the harvest of plants of an area, on the garden as it is recorded now.
const harvest = async (areaId, positions, date) => {
  const seen = await latestRecord(own);
  return one("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,'Outcome','')", [
    own,
    seen.id,
    seen.version,
    id(),
    date,
    bed.id,
    JSON.stringify([{ cropKey, areas: [{ areaId, positions }], weightGrams: null }]),
    'harvested',
  ]);
};

// Each area of the bed as "id x plants", in the order of the drawing; bare ground has no plants.
const areasOf = async () =>
  (await latestRecord(own)).scene.beds[0].areaPlan.areas.map(({ id: areaId, xCm, kind, occupiedPlantPositions }) =>
    [areaId, xCm, kind === 'rows' ? (occupiedPlantPositions?.length ?? 'all') : 'bare'].join(' '),
  );

const proposed = async (plan) =>
  (await review(plan)).proposals
    .map(({ type, areaId, changes }) =>
      [type, areaId, ...changes.map(({ facet, leaves }) => (leaves ? `${facet} leaves` : facet))].join(' '),
    )
    .sort();

const title = async ({ id: activityId }) =>
  (await one('select title from public.garden_activities where id = $1', [activityId])).title;

const numbers = async ({ id: activityId }) =>
  (await one('select area_numbers from public.garden_activities where id = $1', [activityId])).area_numbers;

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

beforeEach(async () => {
  own = await createGarden(garden(a, b, c, d));
});

after(() => db.close());

test('the plants that go from several areas are one activity, done and taken back as one', async () => {
  // The first area goes, the second is emptied, the third loses one plant and the last none.
  const draft = await save(own, garden(bare('b', 60), without(c, first), d));
  const plants = ['planting a crop leaves', 'planting b crop', 'planting c plant-removal'];
  assert.deepEqual(await proposed(draft), plants);
  await rejectsWith(schedule(draft, [row('planting', ['a', 'b'])]), '22023');
  await rejectsWith(schedule(draft, [plantsOut(['a', 'd'])]), '22023');
  await rejectsWith(schedule(draft, [plantsOut(['a', 'b'], { areaId: 'a' })]), '22023');
  const [planned] = await schedule(draft, [plantsOut(['a', 'b', 'c'])]);
  assert.equal(planned.area_id, null);
  // The area that goes is named by the number it has in the garden, the others by theirs in the draft.
  assert.equal(planned.area_numbers, '1, 1–2');
  assert.deepEqual(
    planned.activity_changes.map(({ area, facet, after, positions }) => [area, facet, after === null, positions]),
    [
      ['a', 'crop', true, undefined],
      ['b', 'crop', true, undefined],
      ['c', 'plant-removal', false, [first]],
    ],
  );
  // What it takes out cannot be planned again, alone or with others.
  await rejectsWith(schedule(draft, [row('planting', 'a')]), 'P4513');
  await rejectsWith(schedule(draft, [plantsOut('c')]), 'P4513');
  await rejectsWith(schedule(draft, [plantsOut(['b', 'c'])]), 'P4513');

  const done = await complete(planned, '2026-03-03');
  assert.deepEqual(await areasOf(), ['b 60 bare', 'c 120 2', 'd 180 all']);
  assert.deepEqual(await proposed(draft), []);
  await undo(done);
  assert.deepEqual(await areasOf(), ['a 0 all', 'b 60 all', 'c 120 all', 'd 180 all']);
  assert.deepEqual(await proposed(draft), plants);
});

test('the numbers of its areas follow them while they are all there, and its title stays as it was saved', async () => {
  const draft = await save(own, garden(a, b, without(c, first), without(d, first, second)));
  // The app saves the title with the mark of the numbers, and shows them in its place.
  const saved = 'Rimuovi 3 piante · Aree {#}';
  const [planned] = await schedule(draft, [plantsOut(['c', 'd'], { title: saved })]);
  assert.equal(await numbers(planned), '3–4');
  // In the draft the first area goes: the others move up.
  await save(own, garden(b, without(c, first), without(d, first, second)), draft.id, draft.version);
  assert.equal(await numbers(planned), '2–3');
  assert.equal(await title(planned), saved);
  // Done, it is numbered as the garden numbers them, which still has the first area.
  const done = await complete(planned, '2026-03-03');
  assert.equal(await numbers(done), '3–4');
  assert.equal(await title(done), saved);
});

test('an area whose plants are all gone by then is left as it is, and with none left the work is refused', async () => {
  const draft = await save(own, garden(a, b, without(c, first), without(d, first)));
  const [planned] = await schedule(draft, [plantsOut(['c', 'd'], { plannedDate: '2026-03-06' })]);
  await harvest('c', [first], '2026-03-04');
  const done = await complete(planned, '2026-03-06');
  assert.deepEqual(await areasOf(), ['a 0 all', 'b 60 all', 'c 120 2', 'd 180 2']);
  // Taken back, only the plants it took out return.
  await undo(done);
  assert.deepEqual(await areasOf(), ['a 0 all', 'b 60 all', 'c 120 2', 'd 180 all']);

  own = await createGarden(garden(a, b, c, d));
  const other = await save(own, garden(a, b, without(c, first), without(d, first)));
  const [late] = await schedule(other, [plantsOut(['c', 'd'], { plannedDate: '2026-03-06' })]);
  await harvest('c', [first], '2026-03-04');
  await harvest('d', [first], '2026-03-05');
  await rejectsWith(complete(late, '2026-03-06'), 'P4530');
});

test('plants are taken out before the ground that moves their area is laid out', async () => {
  own = await createGarden(garden(a, c));
  // The first area gives its place to a new one, and the other moves beside it with a plant less.
  const moved = without({ ...c, xCm: 60 }, first);
  const draft = await save(own, garden(bare('n', 0), moved));
  assert.deepEqual(await proposed(draft), [
    'layout c area',
    'layout n area',
    'planting a crop leaves',
    'planting c plant-removal',
  ]);
  const [plants, ground] = await schedule(draft, [
    plantsOut(['a', 'c']),
    row('layout', ['c', 'n'], { plannedDate: '2026-03-04' }),
  ]);
  assert.deepEqual(
    ground.activity_changes.map(({ area, facet }) => [area, facet]),
    [
      ['c', 'area'],
      ['n', 'area'],
    ],
  );
  await rejectsWith(complete(ground, '2026-03-03'), 'P4529');
  const cleared = await complete(plants, '2026-03-03');
  assert.deepEqual(await areasOf(), ['c 120 2']);
  const laid = await complete(ground, '2026-03-04');
  assert.deepEqual(await areasOf(), ['n 0 bare', 'c 60 2']);
  assert.deepEqual(await proposed(draft), []);
  await rejectsWith(undo(cleared), 'P4527');
  await undo(laid);
  await undo(cleared);
  assert.deepEqual(await areasOf(), ['a 0 all', 'c 120 all']);
});

test('the ground of several areas is one layout, which leaves the others to their own', async () => {
  own = await createGarden(garden(bare('c', 120)));
  const draft = await save(own, garden(bare('n', 0), bare('m', 60), bare('c', 180)));
  assert.deepEqual(await proposed(draft), ['layout c area', 'layout m area', 'layout n area']);
  await rejectsWith(schedule(draft, [row('layout', ['n', 'gone'])]), '22023');
  await rejectsWith(schedule(draft, [row('layout', [])]), '22023');
  const [ground] = await schedule(draft, [row('layout', ['n', 'm'])]);
  assert.equal(ground.area_id, null);
  await rejectsWith(schedule(draft, [row('layout', ['m', 'c'])]), 'P4513');
  await complete(ground, '2026-03-03');
  assert.deepEqual(await areasOf(), ['n 0 bare', 'm 60 bare', 'c 120 bare']);
  assert.deepEqual(await proposed(draft), ['layout c area']);
});
