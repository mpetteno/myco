/*
 * Spent plants: one that died or came to the end of its cycle stays where it stands, with a
 * mark, until work from a draft takes it out. The marks are of the recorded garden alone: a
 * draft has none, and names the plants it takes out.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, own;
const { one, user, save, record, createGarden, latestRecord, review, current } = activityCalls(() => db);

const many = async (sql, args) => (await db.query(sql, args)).rows;

// One row of three plants.
const lettuces = patternArea('single', { id: 'a', widthCm: 50, lengthCm: 100, rowCount: 1 });
const [first, second, third] = ['0:0:0', '0:0:1', '0:0:2'];
const cropKey = lettuces.pattern.crop.id;
const garden = (...areas) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }] });
const without = (...positions) => ({ ...lettuces, removedPlantPositions: positions });

const row = (values = {}) => ({
  activityType: 'planting',
  plannedDate: '2026-03-03',
  title: 'Plants out',
  bedId: bed.id,
  areaId: lettuces.id,
  ...values,
});

const removal = (values = {}) => row({ plantRemoval: true, ...values });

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

// Records what became of plants of the area, on the garden as it is recorded now.
const mark = async (kind, positions, date = '2026-03-02') => {
  const seen = await latestRecord(own);
  return one("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,'Outcome','')", [
    own,
    seen.id,
    seen.version,
    id(),
    date,
    bed.id,
    JSON.stringify([{ cropKey, areas: [{ areaId: lettuces.id, positions }], weightGrams: null }]),
    kind,
  ]);
};

// The area as recorded now: its kind, the plants that stand and the marks of the spent ones.
const now = async (gardenId = own) => {
  const [area] = (await latestRecord(gardenId)).scene.beds[0].areaPlan.areas;
  return [area.kind, area.occupiedPlantPositions ?? 'all', area.spentPlantPositions ?? {}];
};

const proposed = async (plan) =>
  (await review(plan)).proposals.map(({ type, areaId, changes }) =>
    [type, areaId, ...changes.map(({ facet, positions }) => [facet, ...(positions ?? [])].join(' '))].join(' '),
  );

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

beforeEach(async () => {
  own = await createGarden(garden(lettuces));
});

after(() => db.close());

test('a plant marked dead or at the end of its cycle stays in place, and a draft has no work for it', async () => {
  const draft = await save(own, garden(lettuces));
  await mark('dead', [first]);
  await mark('finished', [second]);
  assert.deepEqual(await now(), ['rows', 'all', { [first]: 'dead', [second]: 'finished' }]);
  assert.deepEqual(await proposed(draft), []);
  // Only living plants are picked or marked; a harvest also takes those at the end of their cycle.
  for (const kind of ['picked', 'dead', 'finished']) await rejectsWith(mark(kind, [second]), '22023');
  await rejectsWith(mark('harvested', [first]), '22023');
  await mark('harvested', [second, third]);
  assert.deepEqual(await now(), ['rows', [first], { [first]: 'dead' }]);
  // A draft does not hold marks of its own.
  await rejectsWith(mark('removed', [first]), '22023');
});

test('the plants a draft takes out are work of their own, done and taken back with their marks', async () => {
  await mark('dead', [first]);
  await mark('finished', [second]);
  const draft = await save(own, garden(without(first, second)));
  assert.deepEqual(await proposed(draft), [`planting a plant-removal ${first} ${second}`]);
  await rejectsWith(schedule(draft, [row()]), '22023');
  const [planned] = await schedule(draft, [removal()]);
  assert.deepEqual(
    planned.activity_changes.map(({ facet, positions, before: was, after }) => [
      facet,
      positions,
      was.spentPlantPositions,
      'occupiedPlantPositions' in after,
    ]),
    [['plant-removal', [first, second], { [first]: 'dead', [second]: 'finished' }, false]],
  );
  await rejectsWith(schedule(draft, [removal()]), 'P4513');
  const done = await complete(planned, '2026-03-03');
  assert.deepEqual(await now(), ['rows', [third], {}]);
  assert.deepEqual(await proposed(draft), []);
  await undo(done);
  assert.deepEqual(await now(), ['rows', 'all', { [first]: 'dead', [second]: 'finished' }]);
  assert.deepEqual(await proposed(draft), [`planting a plant-removal ${first} ${second}`]);
});

test('a removal planned earlier takes out the planned plants that stand that day, and none is refused', async () => {
  await mark('finished', [first]);
  const draft = await save(own, garden(without(first, second)));
  const [planned] = await schedule(draft, [removal({ plannedDate: '2026-03-06' })]);
  await mark('harvested', [first], '2026-03-04');
  await mark('dead', [third], '2026-03-04');
  const done = await complete(planned, '2026-03-06');
  assert.deepEqual(await now(), ['rows', [third], { [third]: 'dead' }]);
  await undo(done);
  assert.deepEqual(await now(), ['rows', [second, third], { [third]: 'dead' }]);

  // The draft followed the harvest: it no longer takes out the plant that went.
  const followed = await current(draft);
  assert.deepEqual(followed.document.beds[0].areaPlan.areas[0].removedPlantPositions, [second]);
  const [again] = await schedule(followed, [removal({ plannedDate: '2026-03-07' })]);
  await mark('harvested', [second], '2026-03-05');
  await rejectsWith(complete(again, '2026-03-07'), 'P4530');
  assert.deepEqual(await proposed(await current(draft)), []);
});

test('an area cleared of all its plants, planned before they are marked, is still cleared, and they come back marked', async () => {
  const draft = await save(own, garden(clearedGround(lettuces)));
  const [planned] = await schedule(draft, [row()]);
  await mark('finished', [first, second]);
  await mark('harvested', [second], '2026-03-02');
  const done = await complete(planned, '2026-03-03');
  assert.deepEqual(await now(), ['unplanted', 'all', {}]);
  await undo(done);
  assert.deepEqual(await now(), ['rows', [first, third], { [first]: 'finished' }]);
});

test('a draft recorded whole takes its plants out and keeps the marks of the others', async () => {
  await mark('dead', [first]);
  await mark('finished', [second]);
  await record(await save(own, garden(without(first))), '2026-03-04');
  assert.deepEqual(await now(), ['rows', [second, third], { [second]: 'finished' }]);
  // An area with another crop or other rows is planted anew, with no marks.
  await record(await save(own, garden({ ...lettuces, lengthCm: 120 })), '2026-03-05');
  assert.deepEqual(await now(), ['rows', 'all', {}]);
});

test('a garden with spent plants and their removal goes into a file and comes back', async () => {
  await mark('dead', [first]);
  await mark('finished', [second]);
  const draft = await save(own, garden(without(first, second)));
  const [planned] = await schedule(draft, [removal()]);
  await complete(planned, '2026-03-03');
  await mark('dead', [third], '2026-03-04');
  await schedule(await save(own, garden(without(third))), [removal({ plannedDate: '2026-03-08' })]);

  const { data } = await one('select public.export_garden($1) as data', [own]);
  assert.equal(data.formatVersion, 2);
  const copy = id();
  await one('select * from public.import_garden($1,$2,$3)', [copy, 'UTC', data]);
  assert.deepEqual(await now(copy), ['rows', [third], { [third]: 'dead' }]);
  const facets = await many(
    `select status, activity_changes#>>'{0,facet}' as facet from public.garden_activities
     where garden_id=$1 order by planned_date`,
    [copy],
  );
  assert.deepEqual(
    facets.map(({ status, facet }) => `${status} ${facet}`),
    ['completed plant-removal', 'planned plant-removal'],
  );
  // A removal of plants the plan it was scheduled from does not take out is not one Myco wrote.
  const forged = structuredClone(data);
  forged.activities.find((activity) => activity.status === 'planned').activity_changes[0].positions = [first];
  await rejectsWith(one('select * from public.import_garden($1,$2,$3)', [id(), 'UTC', forged]), '23514');
});
