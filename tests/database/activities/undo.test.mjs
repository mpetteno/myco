/*
 * Undoing completed work: it leaves its day and every later record, what came after stays, and the
 * work is to do again. Work something later depends on is refused, naming what comes first. Work
 * recorded on a day before the latest record goes into the later ones the same way.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import {
  activityCalls,
  base,
  bed,
  id,
  mulchDate,
  outsider,
  owner,
  plantingDate,
  today,
  users,
} from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db;
const { one, user, save, record, createGarden, latestRecord, review, current } = activityCalls(() => db);

const straw = [{ id: 'straw-layer', material: { id: 'straw', name: 'Straw', version: 1, notes: '' } }];
const leaves = [{ id: 'leaves-layer', material: { id: 'leaves', name: 'Leaves', version: 1, notes: '' } }];

// Six plants, and an area beside them.
const lettuces = { ...patternArea('single'), id: 'lettuces', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100, mulch: [] };
const beside = { ...lettuces, id: 'beside', xCm: 125 };
const crop = lettuces.pattern.crop;

const turnPositions = [
  ['0:0:0', '1:0:0'],
  ['0:0:1', '1:0:1'],
  ['0:0:2', '1:0:2'],
];

const layout = (areas, extra) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }], ...extra });
const links = [{ bedId: bed.id, areaId: lettuces.id, cropKey: crop.id, transplantOnly: true }];
const seedbed = { seedbed: { links, manual: [] } };

const work = (activityType, scope = {}) => ({
  activityType,
  plannedDate: plantingDate,
  title: activityType,
  bedId: bed.id,
  ...scope,
});

const inLettuces = { areaId: lettuces.id };
const inBeside = { areaId: beside.id };

const schedule = async (draft, row) => {
  const info = await review(draft);
  return one('select * from public.schedule_garden_activities($1,$2,$3,$4,$5,$6,$7,$8)', [
    draft.garden_id,
    draft.id,
    draft.version,
    'UTC',
    info.baseId,
    info.baseVersion,
    id(),
    [row],
  ]);
};

const complete = (activity, date, actual = null) =>
  one(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
    [activity.garden_id, activity.id, activity.version, id(), date, 'Finished', actual],
  );

const doWork = async (draft, row, date, actual) => complete(await schedule(draft, row), date, actual);

// Work refused on that day stays planned: it leaves the calendar here, so other work on its place can be planned.
const refusedPast = async (draft, row, date) => {
  const activity = await schedule(draft, row);
  await rejectsWith(complete(activity, date), 'P4512');
  await db.query('select public.unplan_garden_activity($1,$2,$3,$4,$5)', [
    draft.garden_id,
    draft.id,
    draft.version,
    activity.id,
    activity.version,
  ]);
};

const undo = (activity, { version = activity.version, request = id() } = {}) =>
  db.query('select public.undo_garden_activity($1,$2,$3,$4)', [activity.garden_id, activity.id, version, request]);

const readActivity = (activity) => one('select * from public.garden_activities where id=$1', [activity.id]);

const areasNow = async (garden) => (await latestRecord(garden)).scene.beds[0].areaPlan.areas;
const areaNow = async (garden, areaId) => (await areasNow(garden)).find((area) => area.id === areaId);

const liveScenes = async (garden) =>
  (
    await db.query(
      `select scene from public.garden_records where garden_id=$1 and deleted_at is null
       order by record_date, record_order`,
      [garden],
    )
  ).rows.map((row) => row.scene);

const proposedTypes = async (draft) => (await review(draft)).proposals.map(({ type }) => type);

// The work that comes first, by its title, the numbers of the areas it names when it names any, and its day.
const dependsOn =
  (title, date, areaNumbers) =>
  ({ code, detail }) =>
    code === 'P4527' &&
    assert.deepEqual(JSON.parse(detail), { title, date, ...(areaNumbers && { areaNumbers }) }) === undefined;

const line = (planned) => ({
  crop,
  planned,
  buffer: 0,
  sources: [{ bedId: bed.id, areaId: lettuces.id, bedName: bed.name, areaNumber: 1, count: planned }],
});

const turn = (positions, source = 'external') => ({
  ...work('transplant', inLettuces),
  seedbedLines: [line(6)],
  transplantBatch: { cropKey: crop.id, positions, source, seedbedCount: source === 'seedbed' ? positions.length : 0 },
});

const transplanted = (positions) => [{ actual: positions.length, positions, lost: 0, discarded: 0 }];
const plantTurn = (draft, positions, date) => doWork(draft, turn(positions), date, transplanted(positions));

const harvest = (garden, seen, date) =>
  one("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,'harvested','Harvest','')", [
    garden,
    seen.id,
    seen.version,
    id(),
    date,
    bed.id,
    JSON.stringify([{ cropKey: crop.id, areas: [{ areaId: lettuces.id, positions: ['0:0:0'] }], weightGrams: 300 }]),
  ]);

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('a planting undone leaves its day and every later one, and what was done after stays', async () => {
  const garden = await createGarden(layout([clearedGround(lettuces), clearedGround(beside)]));
  const draft = await save(garden, layout([{ ...lettuces, mulch: straw }, beside]));
  const planted = await doWork(draft, work('planting', inLettuces), plantingDate);
  await doWork(draft, work('mulch', inLettuces), plantingDate);
  await doWork(draft, work('planting', inBeside), mulchDate);
  assert.deepEqual(await proposedTypes(draft), []);

  await undo(planted);
  const [lettuceArea, besideArea] = await areasNow(garden);
  assert.deepEqual([lettuceArea.kind, lettuceArea.mulch, besideArea.kind], ['unplanted', straw, 'rows']);
  for (const scene of await liveScenes(garden)) assert.equal(scene.beds[0].areaPlan.areas[0].kind, 'unplanted');
  assert.equal(await readActivity(planted), undefined);
  assert.deepEqual(await proposedTypes(draft), ['planting']);
  // Gone already: a retry after a lost answer succeeds.
  await undo(planted);

  // The deleted record keeps its recovery copy.
  await db.as(null);
  const copy = await one('select action from public.garden_record_revisions where record_id=$1', [
    planted.completion_record_id,
  ]);
  await user(owner);
  assert.equal(copy.action, 'deletion');
});

test('a planting undone is recorded again in turns, each on the day it was really done', async () => {
  const garden = await createGarden(layout([clearedGround(lettuces), clearedGround(beside)]));
  const whole = await save(garden, layout([lettuces, beside]));
  const planted = await doWork(whole, work('planting', inLettuces), plantingDate);
  await doWork(whole, work('planting', inBeside), mulchDate);
  const draft = await save(garden, layout([lettuces, beside], seedbed), whole.id, whole.version);
  await undo(planted);

  const first = await plantTurn(draft, turnPositions[0], plantingDate);
  const second = await plantTurn(draft, turnPositions[1], today);
  const standing = async () => (await liveScenes(garden)).map((scene) => scene.beds[0].areaPlan.areas[0]);
  assert.deepEqual(
    (await standing()).map((area) => area.occupiedPlantPositions),
    [undefined, turnPositions[0], turnPositions[0], [...turnPositions[0], ...turnPositions[1]].sort()],
  );

  // Undone, a turn takes only its own plants away, and the next one planned goes in all the same.
  const third = await schedule(draft, turn(turnPositions[2]));
  await undo(first);
  assert.deepEqual((await areaNow(garden, lettuces.id)).occupiedPlantPositions, turnPositions[1]);
  await undo(second);
  assert.equal((await areaNow(garden, lettuces.id)).kind, 'unplanted');
  await complete(third, today, transplanted(turnPositions[2]));
  assert.deepEqual((await areaNow(garden, lettuces.id)).occupiedPlantPositions, turnPositions[2]);
});

test('work that later work depends on stays, and the refusal names what comes first', async () => {
  const garden = await createGarden(layout([clearedGround(beside)]));
  const draft = await save(garden, layout([lettuces, clearedGround(beside)]));
  const prepared = await doWork(draft, work('layout', inLettuces), plantingDate);
  const planted = await doWork(draft, work('planting', inLettuces), plantingDate);
  const harvested = await harvest(garden, await latestRecord(garden), mulchDate);
  const before = await liveScenes(garden);
  await assert.rejects(undo(prepared), dependsOn('planting', plantingDate, '1'));
  await assert.rejects(undo(planted), dependsOn('Harvest', mulchDate));
  assert.deepEqual(await liveScenes(garden), before);
  // The draft followed the harvest, and its work went with it to the new version.
  const { version } = await current(draft);
  assert.deepEqual(await readActivity(planted), { ...planted, source_draft_version: version });

  await one('select public.delete_garden_record($1,$2,$3,$4)', [garden, harvested.id, harvested.version, id()]);
  await undo(planted);
  await undo(prepared);
  assert.deepEqual(
    (await areasNow(garden)).map((area) => area.id),
    [beside.id],
  );
  assert.deepEqual(await proposedTypes(await current(draft)), ['layout', 'planting']);
});

test('areas and beds that work removed or cleared come back as they were', async () => {
  const shed = { ...bed, id: 'shed', name: 'Shed bed', xCm: 300, widthCm: 150 };
  const long = { ...bed, id: 'long', name: 'Long bed', yCm: 200 };
  const mulched = { ...lettuces, mulch: straw };
  const ground = clearedGround(beside);
  const original = { ...layout([mulched, ground]), beds: [layout([mulched, ground]).beds[0], shed] };
  // The area is too narrow for its rows, the bare one beside goes, and a bed takes another's place.
  const changed = layout([{ ...clearedGround(mulched), widthCm: 20 }]);
  const garden = await createGarden(original);
  const draft = await save(garden, { ...changed, beds: [...changed.beds, long] });
  const everything = { ...work('layout'), bedId: '' };
  const done = await doWork(draft, everything, plantingDate);
  assert.deepEqual(
    (await latestRecord(garden)).scene.beds.map((item) => item.id),
    [bed.id, long.id],
  );
  assert.equal((await areasNow(garden)).length, 1);
  await undo(done);
  assert.deepEqual((await latestRecord(garden)).scene, original);
});

test('work that left the garden as it was goes back to planned, without what was written when it was done', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const planned = await schedule(draft, work('care'));
  const done = await complete(planned, mulchDate);
  await rejectsWith(undo(done, { version: done.version + 1 }), '40001');
  await user(outsider);
  try {
    await rejectsWith(undo(done), '42501');
  } finally {
    await user(owner);
  }
  const request = id();
  await undo(done, { request });
  const again = await readActivity(done);
  assert.deepEqual(
    [again.status, again.completed_date, again.completed_notes, again.planned_date],
    ['planned', null, null, planned.planned_date],
  );
  await undo(done, { request });
  await rejectsWith(undo(again), '40001');
  assert.equal((await complete(again, today)).status, 'completed');
});

test('a sowing of seedlings is undone once nothing took any, and lost seedlings leave the seedbed’s history', async () => {
  const garden = await createGarden(layout([clearedGround(lettuces)]));
  const draft = await save(garden, layout([lettuces], seedbed));
  const sowingRow = { ...work('seedbed_sowing', { bedId: '' }), seedbedLines: [line(6)] };
  const sown = await doWork(draft, sowingRow, plantingDate, [{ actual: 6, lost: 0, discarded: 0 }]);
  const positions = turnPositions[0];
  const moved = await doWork(draft, turn(positions, 'seedbed'), mulchDate, transplanted(positions));
  const lost = await one(
    "select * from public.record_garden_seedbed_adjustment($1,$2,'seedbed_loss',$3,'UTC',$4,4,'Slugs','')",
    [garden, id(), today, crop.id],
  );
  const events = async () =>
    (await db.query('select kind from public.garden_seedbed_events where garden_id=$1 order by event_order', [garden]))
      .rows;
  await assert.rejects(undo(sown), dependsOn('transplant', mulchDate, '1'));
  assert.equal((await events()).length, 3);
  await undo(moved);
  await assert.rejects(undo(sown), dependsOn('Slugs', today));
  await undo(lost);
  assert.equal(await readActivity(lost), undefined);
  await undo(sown);
  assert.deepEqual(await events(), []);
  assert.equal((await readActivity(sown)).status, 'planned');
});

test('a green manure cut undone gives the green manure back, and its sowing waits for the cut to be undone', async () => {
  const { pattern: _pattern, rowDirection: _direction, ...ground } = clearedGround(lettuces);
  const mixture = {
    id: 'cover-mix',
    name: 'Spring cover',
    notes: '',
    version: 1,
    components: [{ crop, percentage: 100 }],
  };
  const { prepared: _prepared, ...plain } = ground;
  const green = {
    ...plain,
    kind: 'broadcast',
    purpose: 'green_manure',
    density: 12,
    densityUnit: 'g_m2',
    sowing: { kind: 'mixture', mixture },
    mulch: straw,
  };
  const garden = await createGarden(layout([{ ...clearedGround(lettuces), mulch: straw }]));
  const draft = await save(garden, layout([green]));
  const sown = await doWork(draft, { ...work('planting', inLettuces), greenManureSowing: true }, plantingDate);
  const cutRow = {
    ...work('mulch', inLettuces),
    title: 'Cut',
    plannedDate: mulchDate,
    greenManureCut: { profile: 'spring', sowingId: sown.id, nextCropDate: today },
  };
  const sownArea = await areaNow(garden, lettuces.id);
  const cut = await doWork(draft, cutRow, mulchDate);
  assert.equal((await areaNow(garden, lettuces.id)).mulch.length, 2);
  await assert.rejects(undo(sown), dependsOn('Cut', mulchDate, '1'));
  await undo(cut);
  assert.deepEqual(await areaNow(garden, lettuces.id), sownArea);
  assert.equal((await readActivity(cut)).status, 'planned');
  // The cut planned after it still needs its sowing, which goes back to planned with it.
  await undo(sown);
  assert.deepEqual((await areaNow(garden, lettuces.id)).kind, 'unplanted');
  assert.equal((await readActivity(sown)).status, 'planned');
  await complete(await readActivity(cut), mulchDate).then(
    () => assert.fail('The cut needs its sowing'),
    (problem) => assert.equal(problem.code, 'P4515'),
  );
});

test('a record deleted on its own does not stop the work from being undone', async () => {
  const garden = await createGarden(layout([clearedGround(lettuces), clearedGround(beside)]));
  const draft = await save(garden, layout([lettuces, beside]));
  const planted = await doWork(draft, work('planting', inLettuces), plantingDate);
  await one('select public.delete_garden_record($1,$2,1,$3)', [garden, planted.completion_record_id, id()]);
  await doWork(draft, work('planting', inBeside), mulchDate);
  await undo(planted);
  assert.deepEqual(
    (await areasNow(garden)).map((area) => area.kind),
    ['unplanted', 'rows'],
  );
});

test('past work is recorded on its day when nothing after it touched the same place', async () => {
  const garden = await createGarden(layout([clearedGround(beside)]));
  const draft = await save(garden, layout([{ ...lettuces, mulch: straw }, beside]));
  await doWork(draft, work('planting', inBeside), mulchDate);
  await doWork(draft, work('layout', inLettuces), mulchDate);
  // The area was not there yet on that day.
  await refusedPast(draft, work('planting', inLettuces), plantingDate);
  const besideMulch = await save(garden, layout([{ ...beside, mulch: straw }, clearedGround(lettuces)]));
  await doWork(besideMulch, work('mulch', inBeside), plantingDate);
  assert.deepEqual(
    (await liveScenes(garden)).map(
      (scene) => scene.beds[0].areaPlan.areas.find((a) => a.id === beside.id).mulch.length,
    ),
    [0, 1, 1, 1],
  );
  // Mulch spread later on the same place, or a day recorded whole since, keeps what it says.
  const more = await save(garden, layout([{ ...beside, mulch: [...straw, ...leaves] }, clearedGround(lettuces)]));
  await refusedPast(more, work('mulch', inBeside), '2026-03-02');
  await record(more, today);
  const bare = await save(garden, layout([{ ...beside, mulch: [] }, clearedGround(lettuces)]));
  await refusedPast(bare, work('mulch', inBeside), mulchDate);
});
