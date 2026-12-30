/*
 * Dividing a completed planting into turns: the activity stays done on its day with the plants of
 * its first turn, and the others leave its record and every later one, so the draft proposes them.
 * Also transplants recorded together, which put in all the plants planned for them.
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
const { one, user, save, createGarden, latestRecord, review } = activityCalls(() => db);

const straw = [{ id: 'straw-layer', material: { id: 'straw', name: 'Straw', version: 1, notes: '' } }];

// Six plants, and an area beside them.
const lettuces = { ...patternArea('single'), id: 'lettuces', widthCm: 100, lengthCm: 100, mulch: [] };
const beside = { ...lettuces, id: 'beside', xCm: 125 };
const crop = lettuces.pattern.crop;

const turns = [
  ['0:0:0', '1:0:0'],
  ['0:0:1', '1:0:1'],
  ['0:0:2', '1:0:2'],
];

const layout = (areas) => ({
  ...base,
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed: {
    links: areas
      .filter((area) => area.kind === 'rows' && area.pattern.kind === 'single')
      .map((area) => ({ bedId: bed.id, areaId: area.id, cropKey: crop.id, transplantOnly: true })),
    manual: [],
  },
});

const work = (activityType, areaId, extra) => ({
  activityType,
  plannedDate: plantingDate,
  title: activityType,
  bedId: bed.id,
  areaId,
  ...extra,
});

const transplant = (areaId, positions) =>
  work('transplant', areaId, {
    seedbedLines: [
      {
        crop,
        planned: 6,
        buffer: 0,
        sources: [{ bedId: bed.id, areaId, bedName: bed.name, areaNumber: 1, count: 6 }],
      },
    ],
    transplantBatch: { cropKey: crop.id, positions, source: 'external', seedbedCount: 0 },
  });

const recordWork = async (draft, rows, date) => {
  const info = await review(draft);
  return (
    await db.query("select * from public.record_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7,$8,true)", [
      draft.garden_id,
      draft.id,
      draft.version,
      info.baseId,
      info.baseVersion,
      id(),
      JSON.stringify(rows),
      date,
    ])
  ).rows;
};

const workItems = [{ id: 'turn', text: 'Turn 1 of 3', done: false }];

const split = (activity, positions, { version = activity.version, request = id() } = {}) =>
  one('select * from public.split_garden_planting($1,$2,$3,$4,$5,$6,$7)', [
    activity.garden_id,
    activity.id,
    version,
    request,
    JSON.stringify(positions),
    'Transplant · turn 1 of 3',
    JSON.stringify(workItems),
  ]);

const liveRecords = async (garden) =>
  (
    await db.query(
      `select id, title, record_date::text, version, scene from public.garden_records
       where garden_id=$1 and deleted_at is null order by record_date, record_order`,
      [garden],
    )
  ).rows;

const lettucesIn = ({ scene }) => scene.beds[0].areaPlan.areas.find(({ id: areaId }) => areaId === lettuces.id);

const plantedGarden = async (areas = [lettuces, beside]) => {
  const garden = await createGarden(layout(areas.map((area) => ({ ...clearedGround(area), mulch: [] }))));
  const draft = await save(garden, layout(areas));
  const [planted] = await recordWork(draft, [work('planting', lettuces.id)], plantingDate);
  return { garden, draft, planted };
};

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('a planting divided stays done on its day with its first turn, and the others are to do from every later day', async () => {
  const { garden, draft, planted } = await plantedGarden([{ ...lettuces, mulch: straw }, beside]);
  await recordWork(draft, [work('mulch', lettuces.id), work('planting', beside.id)], mulchDate);
  const before = await liveRecords(garden);

  const request = id();
  const divided = await split(planted, turns[0], { request });
  assert.deepEqual(
    [divided.id, divided.activity_type, divided.status, divided.completed_date, divided.title, divided.work_items],
    [planted.id, 'transplant', 'completed', planted.completed_date, 'Transplant · turn 1 of 3', workItems],
  );
  assert.deepEqual(divided.completed_transplant_positions, turns[0]);
  assert.equal(divided.completed_transplant_seedbed_count, 0);
  assert.deepEqual(divided.seedbed_lines[0].sources[0].count, 2);

  const records = await liveRecords(garden);
  assert.deepEqual(
    records.map(({ id: recordId, record_date }) => [recordId, record_date]),
    before.map(({ id: recordId, record_date }) => [recordId, record_date]),
  );
  assert.deepEqual(
    records.map((record) => lettucesIn(record).occupiedPlantPositions),
    [undefined, turns[0], turns[0], turns[0]],
  );
  assert.deepEqual(lettucesIn(records.at(-1)).mulch, straw);
  assert.equal(records[1].title, 'Transplant · turn 1 of 3');
  // Nothing else of the later days changes.
  const others = ({ scene }) => scene.beds[0].areaPlan.areas.filter(({ id: areaId }) => areaId !== lettuces.id);
  assert.deepEqual(records.map(others), before.map(others));
  assert.deepEqual((await review(draft)).proposals.length, 1);

  // Sent again after a lost answer, it changes nothing more.
  assert.deepEqual(await split(planted, turns[0], { request }), divided);
  assert.deepEqual(await liveRecords(garden), records);

  const [second] = await recordWork(draft, [transplant(lettuces.id, turns[1])], mulchDate);
  await recordWork(draft, [transplant(lettuces.id, turns[2])], today);
  assert.deepEqual(second.completed_transplant_positions, turns[1]);
  assert.equal(lettucesIn(await latestRecord(garden)).occupiedPlantPositions, undefined);
  assert.deepEqual((await review(draft)).proposals, []);

  // The turn is undone as any transplant, and only its own plants go.
  await db.query('select public.undo_garden_activity($1,$2,$3,$4)', [garden, divided.id, divided.version, id()]);
  assert.deepEqual(lettucesIn(await latestRecord(garden)).occupiedPlantPositions, [...turns[1], ...turns[2]].sort());

  await db.as(null);
  const copies = await one(
    'select action, previous_record->>$2 as title from public.garden_record_revisions where record_id=$1 and version=$3',
    [planted.completion_record_id, 'title', before[1].version],
  );
  await user(owner);
  assert.deepEqual(copies, { action: 'correction', title: 'planting' });
});

test('a transplant of the whole area is divided too, and an exported garden with it imports again', async () => {
  const garden = await createGarden(layout([clearedGround(lettuces)]));
  const draft = await save(garden, layout([lettuces]));
  const [whole] = await recordWork(draft, [transplant(lettuces.id, turns.flat())], plantingDate);
  assert.equal(lettucesIn(await latestRecord(garden)).occupiedPlantPositions, undefined);
  await split(whole, turns[2]);
  assert.deepEqual(lettucesIn(await latestRecord(garden)).occupiedPlantPositions, turns[2]);

  const { file } = await one('select public.export_garden($1) as file', [garden]);
  const copy = id();
  await db.query('select public.import_garden($1,$2,$3)', [copy, 'UTC', file]);
  assert.deepEqual((await latestRecord(copy)).scene, (await latestRecord(garden)).scene);
});

test('a planting is not divided when later work depends on its plants, when it has two crops, or into plants it never had', async () => {
  const { garden, planted } = await plantedGarden();
  await rejectsWith(split(planted, []), 'P4525');
  await rejectsWith(split(planted, ['9:0:0']), 'P4525');
  await rejectsWith(split(planted, ['0:0:0', '0:0:0']), 'P4525');
  await rejectsWith(split(planted, turns[0], { version: planted.version + 1 }), '40001');
  await user(outsider);
  try {
    await rejectsWith(split(planted, turns[0]), '42501');
  } finally {
    await user(owner);
  }
  const seen = await latestRecord(garden);
  await one("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,'harvested','Harvest','')", [
    garden,
    seen.id,
    seen.version,
    id(),
    mulchDate,
    bed.id,
    JSON.stringify([{ cropKey: crop.id, areas: [{ areaId: lettuces.id, positions: ['0:0:0'] }], weightGrams: 300 }]),
  ]);
  const records = await liveRecords(garden);
  await assert.rejects(split(planted, turns[0]), (problem) => {
    assert.equal(problem.code, 'P4527');
    assert.deepEqual(JSON.parse(problem.detail), { title: 'Harvest', date: mulchDate });
    return true;
  });
  assert.deepEqual(await liveRecords(garden), records);

  const mixed = { ...patternArea('alternating'), id: lettuces.id, lengthCm: 100 };
  const mixture = await plantedGarden([mixed]);
  await rejectsWith(split(mixture.planted, ['0:0:0']), '22023');
});
