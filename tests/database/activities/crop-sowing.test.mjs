/*
 * An area with several crops, each planted its own way: one is sown in place, at its positions, by an
 * activity of its own, while the others are transplanted by theirs.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { component, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, own, draft;
const { one, user, save, createGarden, latestRecord, review } = activityCalls(() => db);

const many = async (sql, args) => (await db.query(sql, args)).rows;

// Two rows, the first of crop a and the second of crop b.
const mixed = (values = {}) => patternArea('alternating', { widthCm: 100, lengthCm: 60, ...values });

const link = { bedId: bed.id, areaId: 'area-a', cropKey: 'crop-a', transplantOnly: true };

const garden = (area, links = []) => ({
  ...base,
  beds: [{ ...bed, areaPlan: patternPlan(area) }],
  ...(links.length && { seedbed: { links, manual: [] } }),
});

const planting = (values) => ({
  plannedDate: '2026-03-03',
  title: 'Planting',
  bedId: bed.id,
  areaId: 'area-a',
  ...values,
});

const sowing = (cropKey, values = {}) => planting({ activityType: 'planting', sownCropKey: cropKey, ...values });

const transplant = (positions, values = {}) =>
  planting({
    activityType: 'transplant',
    seedbedLines: [
      {
        crop: component('a').crop,
        planned: positions.length,
        buffer: 0,
        sources: [{ bedId: bed.id, areaId: 'area-a', bedName: bed.name, areaNumber: 1, count: positions.length }],
      },
    ],
    transplantBatch: { cropKey: 'crop-a', source: 'external', seedbedCount: 0, positions },
    ...values,
  });

const schedule = async (rows, plan = draft) => {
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

const complete = async ({ garden_id: gardenId, id: activityId, version, activity_changes: [change] }, date) => {
  const planted = change.transplantBatch?.positions;
  const { result } = await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true,$6) as result", [
    gardenId,
    activityId,
    version,
    id(),
    date,
    planted && [{ actual: planted.length, positions: planted, lost: 0, discarded: 0 }],
  ]);
  return result.activity;
};

const undo = ({ garden_id: gardenId, id: activityId, version }) =>
  db.query('select public.undo_garden_activity($1,$2,$3,$4)', [gardenId, activityId, version, id()]);

const areaNow = async () => (await latestRecord(own)).scene.beds[0].areaPlan.areas[0];

// The crops whose plants stand in the recorded area, by the index each position names.
const standing = async () => [
  ...new Set((await areaNow()).occupiedPlantPositions?.map((position) => position.split(':')[1])),
];

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

beforeEach(async () => {
  own = await createGarden(garden(clearedGround(mixed())));
  draft = await save(own, garden(mixed(), [link]));
});

after(() => db.close());

test('a crop is sown on its day and another transplanted on its own', async () => {
  const [sown] = await schedule([sowing('crop-b')]);
  const [{ facet, cropKey, positions }] = sown.activity_changes;
  assert.deepEqual([facet, cropKey], ['crop-sowing', 'crop-b']);
  assert.ok(positions.length > 1 && positions.every((position) => position.startsWith('1:1:')));
  assert.deepEqual(
    (await review(draft)).transplantReservations.map((row) => row.id),
    [sown.id],
  );
  await complete(sown, '2026-03-03');
  assert.deepEqual((await areaNow()).occupiedPlantPositions, positions);
  const [planted] = await schedule([transplant(['0:0:0'], { plannedDate: '2026-03-10' })]);
  await complete(planted, '2026-03-10');
  assert.deepEqual((await areaNow()).occupiedPlantPositions, ['0:0:0', ...positions]);
});

test('both crops are sown, each by its own activity, and the area is then whole', async () => {
  const [first, second] = await schedule([sowing('crop-a'), sowing('crop-b', { plannedDate: '2026-03-08' })]);
  await complete(second, '2026-03-08');
  assert.deepEqual(await standing(), ['1']);
  await complete(first, '2026-03-09');
  assert.equal((await areaNow()).occupiedPlantPositions, undefined);
  assert.deepEqual((await review(draft)).proposals, []);
});

test('a crop is not planned twice, nor with the planting of the whole area', async () => {
  await schedule([sowing('crop-b')]);
  const { sownCropKey: _crop, ...whole } = sowing('crop-b');
  await rejectsWith(schedule([sowing('crop-b')]), 'P4513');
  await rejectsWith(schedule([whole]), 'P4513');
  const [other] = await schedule([transplant(['0:0:0'])]);
  await rejectsWith(schedule([sowing('crop-a')]), 'P4513');
  await complete(other, '2026-03-05');
  // What is still free of a crop partly planted can be sown.
  const [rest] = await schedule([sowing('crop-a')]);
  assert.ok(!rest.activity_changes[0].positions.includes('0:0:0'));
});

test('only a planting of one area names a crop to sow, and one that the area has', async () => {
  await rejectsWith(schedule([sowing('crop-c')]), '22023');
  await rejectsWith(schedule([sowing('')]), '22023');
  await rejectsWith(schedule([sowing(1)]), '22023');
  await rejectsWith(schedule([sowing('crop-b', { areaId: undefined })]), '22023');
  await rejectsWith(schedule([sowing('crop-b', { activityType: 'mulch' })]), '22023');
  const [sown] = await schedule([sowing('crop-b')]);
  await complete(sown, '2026-03-03');
  await rejectsWith(schedule([sowing('crop-b')]), '22023');
});

test('undoing a sowing leaves the other crop where it stands', async () => {
  const [sown, planted] = await schedule([sowing('crop-b'), transplant(['0:0:0'])]);
  const seeds = await complete(sown, '2026-03-03');
  await complete(planted, '2026-03-04');
  await undo(seeds);
  assert.deepEqual((await areaNow()).occupiedPlantPositions, ['0:0:0']);
});

test('sowings planned and done come back with an exported garden, and none at the positions of another crop', async () => {
  const [sown] = await schedule([sowing('crop-b'), sowing('crop-a', { plannedDate: '2026-03-20' })]);
  await complete(sown, '2026-03-03');
  const { data } = await one('select public.export_garden($1) as data', [own]);
  const { id: copy } = await one('select (public.import_garden($1,$2,$3)).id', [id(), 'UTC', data]);
  const changes = async (gardenId) =>
    many('select activity_changes from public.garden_activities where garden_id = $1 order by planned_date', [
      gardenId,
    ]);
  assert.deepEqual(await changes(copy), await changes(own));
  data.activities[1].activity_changes[0].cropKey = 'crop-b';
  await rejectsWith(one('select public.import_garden($1,$2,$3)', [id(), 'UTC', data]), '23514');
});
