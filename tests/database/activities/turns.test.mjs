/*
 * An area planted a part at a time: its turns are transplants like the others, scheduled and
 * recorded one by one, also after everything planted before was harvested or the turns changed. The
 * setting is the draft's: no record, proposal or activity holds it.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db;
const { one, user, save, createGarden, review, current } = activityCalls(() => db);

// Six plants in three turns of two.
const area = { ...patternArea('single'), id: 'lettuces', widthCm: 100, lengthCm: 100 };
const inTurns = (turns) => ({ ...area, succession: { turns, intervalDays: 14 } });
const cropKey = area.pattern.crop.id;

const turnPositions = [
  ['0:0:0', '1:0:0'],
  ['0:0:1', '1:0:1'],
  ['0:0:2', '1:0:2'],
];

const layout = (planned, extra) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(planned) }], ...extra });
const links = [{ bedId: bed.id, areaId: area.id, cropKey, transplantOnly: true }];
const planted = (turns) => layout(inTurns(turns), { seedbed: { links, manual: [] } });

const turn = (positions, plannedDate) => ({
  activityType: 'transplant',
  plannedDate,
  title: 'Transplant',
  bedId: bed.id,
  areaId: area.id,
  seedbedLines: [
    {
      crop: area.pattern.crop,
      planned: 6,
      buffer: 0,
      sources: [{ bedId: bed.id, areaId: area.id, bedName: bed.name, areaNumber: 1, count: 6 }],
    },
  ],
  transplantBatch: { cropKey, positions, source: 'external', seedbedCount: 0 },
});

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

const complete = (activity, date, positions) =>
  one(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
    [
      activity.garden_id,
      activity.id,
      activity.version,
      id(),
      date,
      '',
      [{ actual: positions.length, positions, lost: 0, discarded: 0 }],
    ],
  );

const plant = async (draft, positions, date) => {
  const done = await complete(await schedule(draft, turn(positions, date)), date, positions);
  return one('select * from public.garden_records where id=$1', [done.completion_record_id]);
};

const outcome = (kind, weightGrams) => (record, positions, date) =>
  one(`select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,'${kind}','Outcome','')`, [
    record.garden_id,
    record.id,
    record.version,
    id(),
    date,
    bed.id,
    JSON.stringify([{ cropKey, areas: [{ areaId: area.id, positions }], weightGrams }]),
  ]);

const harvest = outcome('harvested', 500);
const lose = outcome('dead', null);

const standing = (record) => record.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions;

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('each turn is recorded after the one before was harvested, and no record tells of the turns', async () => {
  const garden = await createGarden(layout(clearedGround(area)));
  const draft = await save(garden, planted(3));
  const proposed = JSON.stringify((await review(draft)).proposals);
  assert.doesNotMatch(proposed, /succession/);
  const first = await plant(draft, turnPositions[0], '2026-03-07');
  assert.deepEqual(standing(first), turnPositions[0]);
  const harvested = await harvest(first, turnPositions[0], '2026-03-20');
  // The draft followed the harvest: the places of the first turn are empty in it, and stay so.
  const followed = await current(draft);
  assert.deepEqual(standing({ scene: followed.document }), [...turnPositions[1], ...turnPositions[2]].sort());
  const second = await plant(followed, turnPositions[1], '2026-03-21');
  assert.deepEqual(standing(second), turnPositions[1]);
  const third = await plant(followed, turnPositions[2], '2026-04-04');
  assert.deepEqual(standing(third), [...turnPositions[1], ...turnPositions[2]].sort());
  for (const record of [first, harvested, second, third])
    assert.doesNotMatch(JSON.stringify([record.scene, record.changes]), /succession/);
  const closed = await one('select * from public.set_garden_draft_closed($1,$2,$3,true)', [
    garden,
    draft.id,
    followed.version,
  ]);
  assert.ok(closed.closed_at);
});

test('a plant of an earlier turn that died keeps its mark through the turns planted after it, and their undo', async () => {
  const garden = await createGarden(layout(clearedGround(area)));
  const draft = await save(garden, planted(3));
  const first = await plant(draft, turnPositions[0], '2026-03-07');
  const [lost] = turnPositions[0];
  const marks = (record) => record.scene.beds[0].areaPlan.areas[0].spentPlantPositions;
  assert.deepEqual(marks(await lose(first, [lost], '2026-03-10')), { [lost]: 'dead' });
  // The plan still has the two turns to plant, and nothing else: the mark is no difference.
  assert.deepEqual(
    (await review(draft)).proposals.map(({ type, changes }) => [type, changes.map(({ facet }) => facet)]),
    [['planting', ['crop']]],
  );
  const second = await plant(draft, turnPositions[1], '2026-03-21');
  assert.deepEqual(standing(second), [...turnPositions[0], ...turnPositions[1]].sort());
  assert.deepEqual(marks(second), { [lost]: 'dead' });
  const third = await schedule(draft, turn(turnPositions[2], '2026-04-04'));
  const done = await complete(third, '2026-04-04', turnPositions[2]);
  const whole = await one('select * from public.garden_records where id=$1', [done.completion_record_id]);
  assert.equal(standing(whole), undefined);
  assert.deepEqual(marks(whole), { [lost]: 'dead' });
  await db.query('select public.undo_garden_activity($1,$2,$3,$4)', [garden, done.id, done.version, id()]);
  const { scene } = await one(
    'select scene from public.garden_records where garden_id=$1 and deleted_at is null order by record_date desc, record_order desc limit 1',
    [garden],
  );
  assert.deepEqual(scene.beds[0].areaPlan.areas[0].spentPlantPositions, { [lost]: 'dead' });
  assert.deepEqual(
    scene.beds[0].areaPlan.areas[0].occupiedPlantPositions,
    [...turnPositions[0], ...turnPositions[1]].sort(),
  );
});

test('a draft whose turns changed after the first goes on with the others', async () => {
  const garden = await createGarden(layout(clearedGround(area)));
  const draft = await save(garden, planted(3));
  await plant(draft, turnPositions[0], '2026-03-07');
  const changed = await save(garden, planted(2), draft.id, draft.version);
  const info = await review(changed);
  assert.deepEqual(
    info.related.map(({ status, completedTransplantPositions }) => [status, completedTransplantPositions]),
    [['completed', turnPositions[0]]],
  );
  const rest = await plant(changed, [...turnPositions[1], ...turnPositions[2]], '2026-03-21');
  assert.equal(standing(rest)?.length ?? 6, 6);
});

test('an area recorded as planted whole is replaced by one like it, planted in turns in the same place', async () => {
  const garden = await createGarden(layout(area));
  const again = { ...inTurns(3), id: 'lettuces-again' };
  const againLinks = links.map((link) => ({ ...link, areaId: again.id }));
  const draft = await save(garden, layout(again, { seedbed: { links: againLinks, manual: [] } }));
  const { proposals } = await review(draft);
  // The plants recorded are cleared, which takes their area away, before the new one takes its place.
  assert.deepEqual(
    proposals.map(({ type, areaId }) => [type, areaId]),
    [
      ['layout', again.id],
      ['planting', area.id],
      ['planting', again.id],
    ],
  );
  const work = { plannedDate: '2026-03-01', title: 'Work', bedId: bed.id };
  await complete(await schedule(draft, { ...work, activityType: 'planting', areaId: area.id }), '2026-03-01', []);
  await complete(await schedule(draft, { ...work, activityType: 'layout', areaId: again.id }), '2026-03-01', []);
  const { areaId: _area, ...row } = turn(turnPositions[0], '2026-03-07');
  const seedbedLines = row.seedbedLines.map((line) => ({
    ...line,
    sources: line.sources.map((source) => ({ ...source, areaId: again.id })),
  }));
  const done = await complete(
    await schedule(draft, { ...row, areaId: again.id, seedbedLines }),
    '2026-03-07',
    turnPositions[0],
  );
  const record = await one('select * from public.garden_records where id=$1', [done.completion_record_id]);
  assert.deepEqual(
    record.scene.beds[0].areaPlan.areas.map(({ id: areaId }) => areaId),
    [again.id],
  );
  assert.deepEqual(standing(record), turnPositions[0]);
});
