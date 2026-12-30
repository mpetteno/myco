/*
 * Clearing as work: an area a draft no longer has, and that holds plants or mulch, is not taken
 * away as layout work. Its plants and its mulch are cleared, each on its day, and the area goes
 * with the last of them.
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

const straw = (areaId) => [{ id: `straw-${areaId}`, material: { id: 'straw', name: 'Straw', notes: '', version: 1 } }];

const planted = (areaId, xCm, values = {}) => ({
  ...patternArea('single', { id: areaId, xCm, widthCm: 50, lengthCm: 50, rowCount: 1 }),
  ...values,
});

const mulched = (areaId, xCm) => planted(areaId, xCm, { mulch: straw(areaId) });
const bare = (areaId, xCm) => clearedGround(planted(areaId, xCm));
const garden = (...areas) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }] });

const row = (activityType, areaId, values = {}) => ({
  activityType,
  plannedDate: '2026-03-03',
  title: `${activityType} ${areaId}`,
  bedId: bed.id,
  areaId,
  ...values,
});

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

// Each area of the bed as "id kind mulch", in the order of the drawing.
const areasOf = async (gardenId = own) =>
  (await latestRecord(gardenId)).scene.beds[0].areaPlan.areas.map(({ id: areaId, kind, mulch }) =>
    [areaId, kind, ...mulch.map(({ material }) => material.id)].join(' '),
  );

const proposed = async (plan) =>
  (await review(plan)).proposals.map(({ type, areaId, changes }) =>
    [type, areaId, ...changes.map(({ facet, leaves }) => (leaves ? `${facet} leaves` : facet))].join(' '),
  );

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

beforeEach(async () => {
  own = await createGarden(garden(mulched('a', 0), mulched('b', 60), bare('c', 120)));
});

after(() => db.close());

test('an area with plants and mulch that the draft removes is two clearings, and one in its place waits for both', async () => {
  const draft = await save(own, garden(planted('n', 0), mulched('b', 60), bare('c', 120)));
  assert.deepEqual((await proposed(draft)).sort(), [
    'layout n area',
    'mulch a mulch leaves',
    'planting a crop leaves',
    'planting n crop',
  ]);
  const [plants, mulch, place, crop] = await schedule(draft, [
    row('planting', 'a'),
    row('mulch', 'a', { plannedDate: '2026-03-05' }),
    row('layout', 'n', { plannedDate: '2026-03-06' }),
    row('planting', 'n', { plannedDate: '2026-03-07' }),
  ]);
  assert.deepEqual(
    [plants, mulch].map(({ area_number: number, activity_changes: [change] }) => [
      number,
      change.after,
      change.leaves,
      change.bounds.area.widthCm,
    ]),
    [
      [1, null, true, 50],
      [1, [], true, 50],
    ],
  );
  await rejectsWith(complete(place, '2026-03-03'), 'P4529');
  await complete(plants, '2026-03-03');
  assert.deepEqual(await areasOf(), ['a unplanted straw', 'b rows straw', 'c unplanted']);
  await rejectsWith(complete(place, '2026-03-04'), 'P4529');
  await complete(mulch, '2026-03-05');
  assert.deepEqual(await areasOf(), ['b rows straw', 'c unplanted']);
  await complete(place, '2026-03-06');
  await complete(crop, '2026-03-07');
  assert.deepEqual(await areasOf(), ['n rows', 'b rows straw', 'c unplanted']);
  assert.deepEqual(await proposed(draft), []);
});

test('the clearings are done in either order, and undone also once the area is gone', async () => {
  const draft = await save(own, garden(mulched('b', 60), bare('c', 120)));
  const [plants, mulch] = await schedule(draft, [row('planting', 'a'), row('mulch', 'a')]);
  const noMulch = await complete(mulch, '2026-03-03');
  assert.deepEqual(await areasOf(), ['a rows', 'b rows straw', 'c unplanted']);
  const noPlants = await complete(plants, '2026-03-04');
  assert.deepEqual(await areasOf(), ['b rows straw', 'c unplanted']);
  // The mulch comes back on the area, which is bare ground as the plants are still cleared.
  await undo(noMulch);
  assert.deepEqual(await areasOf(), ['a unplanted straw', 'b rows straw', 'c unplanted']);
  await undo(noPlants);
  assert.deepEqual(await areasOf(), ['a rows straw', 'b rows straw', 'c unplanted']);
  const { scene } = await latestRecord(own);
  assert.deepEqual(scene.beds[0].areaPlan.areas[0], mulched('a', 0));
  assert.deepEqual((await proposed(draft)).sort(), ['mulch a mulch leaves', 'planting a crop leaves']);
});

test('a clearing is not undone once its place holds another area', async () => {
  const draft = await save(own, garden(planted('n', 0), mulched('b', 60), bare('c', 120)));
  const [plants, mulch, place] = await schedule(draft, [
    row('planting', 'a'),
    row('mulch', 'a'),
    row('layout', 'n', { plannedDate: '2026-03-06' }),
  ]);
  const noPlants = await complete(plants, '2026-03-03');
  await complete(mulch, '2026-03-03');
  await complete(place, '2026-03-06');
  await rejectsWith(undo(noPlants), 'P4527');
  assert.deepEqual(await areasOf(), ['n unplanted', 'b rows straw', 'c unplanted']);
});

test('mulch taken off several areas is one activity, with an area that goes among them', async () => {
  const draft = await save(own, garden(planted('b', 60), bare('c', 120)));
  assert.deepEqual((await proposed(draft)).sort(), ['mulch a mulch leaves', 'mulch b mulch', 'planting a crop leaves']);
  const [mulch] = await schedule(draft, [row('mulch', null, { areaIds: ['a', 'b'] })]);
  assert.deepEqual(
    mulch.activity_changes.map(({ area, after }) => [area, after]),
    [
      ['a', []],
      ['b', []],
    ],
  );
  await complete(mulch, '2026-03-03');
  assert.deepEqual(await areasOf(), ['a rows', 'b rows', 'c unplanted']);
  const [plants] = await schedule(draft, [row('planting', 'a')]);
  await complete(plants, '2026-03-04');
  assert.deepEqual(await areasOf(), ['b rows', 'c unplanted']);
});

test('plants taken out of an area that stays leave its ground and its mulch', async () => {
  const draft = await save(own, garden(clearedGround(mulched('a', 0)), mulched('b', 60), bare('c', 120)));
  assert.deepEqual(await proposed(draft), ['planting a crop']);
  const [plants] = await schedule(draft, [row('planting', 'a')]);
  assert.equal(plants.activity_changes[0].leaves, undefined);
  await complete(plants, '2026-03-03');
  assert.deepEqual(await areasOf(), ['a unplanted straw', 'b rows straw', 'c unplanted']);
});

test('bare ground that the draft removes is layout work, as before', async () => {
  const draft = await save(own, garden(mulched('a', 0), mulched('b', 60)));
  assert.deepEqual(await proposed(draft), ['layout c area']);
  const [gone] = await schedule(draft, [row('layout', 'c')]);
  await complete(gone, '2026-03-03');
  assert.deepEqual(await areasOf(), ['a rows straw', 'b rows straw']);
});

test('rows whose plants were all harvested are not cleared: their area goes with its mulch, or as layout work', async () => {
  const harvested = (areaId, xCm, values) => planted(areaId, xCm, { occupiedPlantPositions: [], ...values });
  own = await createGarden(garden(harvested('a', 0, { mulch: straw('a') }), harvested('b', 60), bare('c', 120)));
  const draft = await save(own, garden(bare('c', 120)));
  assert.deepEqual((await proposed(draft)).sort(), ['layout b area', 'mulch a mulch leaves']);
  const [mulch, gone] = await schedule(draft, [row('mulch', 'a'), row('layout', 'b')]);
  const noMulch = await complete(mulch, '2026-03-03');
  await complete(gone, '2026-03-03');
  assert.deepEqual(await areasOf(), ['c unplanted']);
  await undo(noMulch);
  const [back] = (await latestRecord(own)).scene.beds[0].areaPlan.areas;
  assert.deepEqual(back, harvested('a', 0, { mulch: straw('a') }));
});

test('clearings planned and done come back with an exported garden, and layout work that removes an area with its mulch still goes', async () => {
  const draft = await save(own, garden(mulched('b', 60), bare('c', 120)));
  const [plants] = await schedule(draft, [row('planting', 'a'), row('mulch', 'a', { plannedDate: '2026-03-20' })]);
  await complete(plants, '2026-03-03');
  const { data } = await one('select public.export_garden($1) as data', [own]);
  const bring = async (file) => (await one('select (public.import_garden($1,$2,$3)).id', [id(), 'UTC', file])).id;
  const changes = (gardenId) =>
    many('select activity_changes from public.garden_activities where garden_id = $1 order by planned_date', [
      gardenId,
    ]);
  assert.deepEqual(await changes(await bring(data)), await changes(own));

  // Layout work that takes the whole area away, with its mulch, as no plan writes it now.
  const pending = data.activities.find(({ status }) => status === 'planned');
  const [change] = pending.activity_changes;
  const [ground] = (await latestRecord(own)).scene.beds[0].areaPlan.areas;
  const removal = { facet: 'area', bed: bed.id, area: 'a', before: ground, after: null, bounds: null };
  const older = { ...pending, activity_type: 'layout', activity_changes: [removal] };
  const copy = await bring({ ...data, activities: data.activities.map((a) => (a === pending ? older : a)) });
  const [old] = await many("select * from public.garden_activities where garden_id = $1 and status = 'planned'", [
    copy,
  ]);
  await complete(old, '2026-03-20');
  assert.deepEqual(await areasOf(copy), ['b rows straw', 'c unplanted']);
  pending.activity_changes = [{ ...change, leaves: false }];
  await rejectsWith(bring(data), '23514');
});
