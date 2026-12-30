/*
 * An open draft follows the recorded garden: what a harvest, work of another draft, or a record
 * corrected or deleted changes there reaches it wherever it was still as the garden was. What the
 * draft had changed stays its own, and so does the plan of a draft made after the one the work
 * comes from.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, own;
const { one, user, save: saveDraft, record, createGarden, latestRecord, review, current } = activityCalls(() => db);

// A new draft is made a moment after the one before: which was made first is told by the clock,
// and the test database's clock counts milliseconds.
const save = async (garden, document, ...existing) => {
  if (!existing.length) await pause(2);
  return saveDraft(garden, document, ...existing);
};

const many = async (sql, args) => (await db.query(sql, args)).rows;

// Two rows of three plants each, side by side.
const planted = (areaId, xCm, values = {}) => ({
  ...patternArea('single', { id: areaId, xCm, widthCm: 50, lengthCm: 100, rowCount: 1 }),
  ...values,
});

const lettuces = planted('a', 0);
const beans = planted('b', 100);
const [first, second, third] = ['0:0:0', '0:0:1', '0:0:2'];
const cropKey = lettuces.pattern.crop.id;
const straw = [{ id: 'straw-layer', material: { id: 'straw', name: 'Straw', notes: '', version: 1 } }];

const otherCrop = {
  ...lettuces,
  pattern: { ...lettuces.pattern, crop: { ...lettuces.pattern.crop, id: 'type-b', name: 'Type B' } },
};

const links = [{ bedId: bed.id, areaId: lettuces.id, cropKey, transplantOnly: true }];
const garden = (...areas) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }] });

const row = (activityType, areaId, values = {}) => ({
  activityType,
  plannedDate: '2026-03-03',
  title: `${activityType} ${areaId}`,
  bedId: bed.id,
  areaId,
  ...values,
});

const transplant = (positions) =>
  row('transplant', lettuces.id, {
    seedbedLines: [
      {
        crop: lettuces.pattern.crop,
        planned: positions.length,
        buffer: 0,
        sources: [{ bedId: bed.id, areaId: lettuces.id, bedName: bed.name, areaNumber: 1, count: positions.length }],
      },
    ],
    transplantBatch: { cropKey, positions, source: 'external', seedbedCount: 0 },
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

const complete = async ({ garden_id: gardenId, id: activityId, version }, date = '2026-03-03', actual = null) =>
  (
    await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true,$6) as result", [
      gardenId,
      activityId,
      version,
      id(),
      date,
      actual && JSON.stringify(actual),
    ])
  ).result.activity;

// A transplant says how many of its plants went in: all of them, here.
const doWork = async (plan, ...rows) => {
  const done = [];
  for (const planned of await schedule(plan, rows)) {
    const positions = planned.activity_changes[0]?.transplantBatch?.positions;
    const actual = positions && [{ actual: positions.length, positions, lost: 0, discarded: 0 }];
    done.push(await complete(planned, '2026-03-03', actual));
  }
  return done;
};

const undo = ({ garden_id: gardenId, id: activityId, version }) =>
  db.query('select public.undo_garden_activity($1,$2,$3,$4)', [gardenId, activityId, version, id()]);

const harvest = async (positions, areaId = lettuces.id) => {
  const seen = await latestRecord(own);
  return one(
    "select * from public.record_garden_plant_outcome($1,$2,$3,$4,'2026-03-02','UTC',$5,$6,'harvested','Harvest','')",
    [
      own,
      seen.id,
      seen.version,
      id(),
      bed.id,
      JSON.stringify([{ cropKey, areas: [{ areaId, positions }], weightGrams: 300 }]),
    ],
  );
};

const forget = (saved) => one('select public.delete_garden_record($1,$2,$3,$4)', [own, saved.id, saved.version, id()]);

// An area of the draft as it is now: its kind, the places it plans a plant at, and its version.
const seen = async (draft, areaId = lettuces.id) => {
  const { document, version } = await current(draft);
  const area = document.beds[0].areaPlan.areas.find((item) => item.id === areaId);
  return [area?.kind ?? 'gone', area?.occupiedPlantPositions ?? 'all', version];
};

const proposed = async (draft) =>
  (await review(await current(draft))).proposals.map(({ type, areaId, changes }) =>
    [type, areaId, ...changes.map(({ facet }) => facet)].join(' '),
  );

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

beforeEach(async () => {
  own = await createGarden(garden(lettuces, beans));
});

after(() => db.close());

test('a harvest leaves the places empty in the open drafts, which have no work for them, and its deletion brings the plants back', async () => {
  const same = await save(own, garden(lettuces, beans));
  const mulched = await save(own, garden({ ...lettuces, mulch: straw, succession: { turns: 3 } }, beans));
  const another = await save(own, garden(otherCrop, beans));
  const closed = await save(own, garden(lettuces, beans));
  await doWork(closed, row('care', lettuces.id));
  await one('select * from public.set_garden_draft_closed($1,$2,$3,true)', [own, closed.id, closed.version]);
  const [care] = await schedule(same, [row('care', lettuces.id)]);

  const harvested = await harvest([first, second]);
  assert.deepEqual(await seen(same), ['rows', [third], 2]);
  assert.deepEqual(await seen(mulched), ['rows', [third], 2]);
  assert.deepEqual(await seen(another), ['rows', 'all', 1]);
  assert.deepEqual(await seen(closed), ['rows', 'all', 1]);
  assert.deepEqual(await proposed(same), []);
  assert.deepEqual(await proposed(mulched), ['mulch a mulch']);
  // The work planned from the draft goes with it to its new version.
  const { source_draft_version: version } = await one('select * from public.garden_activities where id=$1', [care.id]);
  assert.equal(version, 2);
  // An editor that still holds the draft as it was cannot write over what it took.
  await rejectsWith(save(own, same.document, same.id, same.version), '40001');

  await forget(harvested);
  assert.deepEqual(await seen(same), ['rows', 'all', 3]);
  assert.deepEqual(await seen(mulched), ['rows', 'all', 3]);
  assert.deepEqual(await proposed(same), []);
});

test('an area that follows its plants keeps every other field as it was, down to the empty ones', async () => {
  // A material as the catalogue gives it, with a field that says nothing.
  const cover = [{ id: 'cover-layer', material: { ...straw[0].material, cultivarId: null } }];
  const covered = garden({ ...lettuces, mulch: cover }, beans);
  await record(await save(own, covered), '2026-03-01');
  const draft = await save(own, covered);
  await harvest([second]);
  const [area] = (await current(draft)).document.beds[0].areaPlan.areas;
  assert.deepEqual(area, (await latestRecord(own)).scene.beds[0].areaPlan.areas[0]);
  assert.deepEqual(area.mulch, cover);
  assert.deepEqual(await proposed(draft), []);
});

test('plants that work of a draft takes out go from the other drafts, and come back when it is undone', async () => {
  const early = await save(own, garden(lettuces, beans));
  const source = await save(own, garden({ ...lettuces, removedPlantPositions: [first] }, clearedGround(beans)));
  // Made after: it follows that draft, not the garden, but for the plants that go or come back.
  const later = await save(own, garden(lettuces, { ...beans, mulch: straw }));
  const [removal, clearing] = await doWork(
    source,
    row('planting', lettuces.id, { plantRemoval: true }),
    row('planting', beans.id),
  );
  assert.deepEqual(await seen(early), ['rows', [second, third], 3]);
  assert.deepEqual(await seen(early, beans.id), ['unplanted', 'all', 3]);
  assert.deepEqual(await proposed(early), []);
  assert.deepEqual(await seen(later), ['rows', [second, third], 2]);
  assert.deepEqual(await seen(later, beans.id), ['rows', 'all', 2]);
  assert.deepEqual(await seen(source), ['rows', 'all', 1]);
  assert.deepEqual(await proposed(source), []);

  await undo(clearing);
  await undo(removal);
  assert.deepEqual(await seen(early), ['rows', 'all', 5]);
  assert.deepEqual(await seen(early, beans.id), ['rows', 'all', 5]);
  assert.deepEqual(await seen(later), ['rows', 'all', 3]);
  assert.deepEqual(await proposed(source), ['planting a plant-removal', 'planting b crop']);
});

test('a planting reaches the drafts made before its own, and one made after keeps the ground bare', async () => {
  const bare = garden(clearedGround(lettuces), beans);
  await record(await save(own, bare), '2026-03-02');
  const early = await save(own, bare);
  const source = await save(own, { ...garden(lettuces, beans), seedbed: { links, manual: [] } });
  const winter = await save(own, bare);
  const [done] = await doWork(source, transplant([first, second, third]));
  assert.deepEqual(await seen(early), ['rows', 'all', 2]);
  assert.deepEqual(await proposed(early), []);
  assert.deepEqual(await seen(winter), ['unplanted', 'all', 1]);
  assert.deepEqual(await proposed(winter), ['planting a crop']);

  // A record deleted on its own takes the plants from the garden, not the plan from its draft.
  const recorded = await one('select * from public.garden_records where id=$1', [done.completion_record_id]);
  await forget(recorded);
  assert.deepEqual(await seen(early), ['unplanted', 'all', 3]);
  assert.deepEqual(await seen(source), ['rows', 'all', 1]);
  assert.deepEqual(await seen(winter), ['unplanted', 'all', 1]);
});

test('a bed, an area, a mulch, a composter and the size of the garden reach a draft, each where it still was as the garden', async () => {
  const early = await save(own, garden(lettuces, { ...beans, xCm: 150 }));
  const bin = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 0, yCm: 400 };
  const beside = { id: 'second', name: 'Second bed', xCm: 300, yCm: 0, widthCm: 100, lengthCm: 100 };
  const source = await save(own, {
    ...base,
    dimensions: { widthCm: 600, lengthCm: 500 },
    beds: [
      { ...bed, name: 'Renamed', areaPlan: patternPlan({ ...lettuces, mulch: straw }, beans, planted('new', 180)) },
      beside,
    ],
    composters: [bin],
  });
  await record(source, '2026-03-04');
  const { document, missed_areas: missed } = await current(early);
  assert.deepEqual(document.dimensions, { widthCm: 600, lengthCm: 500 });
  assert.deepEqual(
    document.beds.map((item) => [item.id, item.name]),
    [
      [bed.id, 'Renamed'],
      ['second', 'Second bed'],
    ],
  );
  assert.deepEqual(document.composters, [bin]);
  // Its own place for the beans stays, and the new area has no room beside them.
  assert.deepEqual(
    document.beds[0].areaPlan.areas.map((area) => [area.id, area.xCm, area.mulch.length]),
    [
      ['a', 0, 1],
      ['b', 150, 0],
    ],
  );
  assert.deepEqual(
    missed.map((item) => [item.recorded, item.kind, item.bedId, item.area.id]),
    [[true, 'area', bed.id, 'new']],
  );
  // The draft recorded whole says how the garden was that day, and stays as it is.
  await harvest([first]);
  assert.equal((await current(source)).version, 1);
  assert.deepEqual(await seen(early), ['rows', [second, third], 3]);
});

test('a correction of the latest record reaches the drafts, and what found no room is named until the draft is saved', async () => {
  const early = await save(own, garden(lettuces, beans, planted('own', 180)));
  const { id: recordId, version, scene } = await latestRecord(own);
  const corrected = {
    ...scene,
    beds: [{ ...scene.beds[0], areaPlan: patternPlan({ ...lettuces, mulch: straw }, beans, planted('new', 180)) }],
  };
  await one("select * from public.save_garden_record($1,$2,$3,$4,'2026-03-01','UTC','Recorded','',$5,'layout',null)", [
    own,
    recordId,
    version,
    id(),
    corrected,
  ]);
  const followed = await current(early);
  assert.deepEqual(
    followed.document.beds[0].areaPlan.areas.map((area) => [area.id, area.mulch.length]),
    [
      ['a', 1],
      ['b', 0],
      ['own', 0],
    ],
  );
  assert.deepEqual(
    followed.missed_areas.map((item) => item.area.id),
    ['new'],
  );
  const saved = await save(own, followed.document, early.id, followed.version);
  assert.deepEqual(saved.missed_areas, []);
});

test('a planting divided into turns leaves only its first turn in the other drafts, and its own proposes the rest', async () => {
  const bare = garden(clearedGround(lettuces), beans);
  await record(await save(own, bare), '2026-03-02');
  const early = await save(own, bare);
  const source = await save(own, { ...garden(lettuces, beans), seedbed: { links, manual: [] } });
  const [planted] = await doWork(source, transplant([first, second, third]));
  assert.deepEqual(await seen(early), ['rows', 'all', 2]);
  await one('select * from public.split_garden_planting($1,$2,$3,$4,$5,$6,$7)', [
    own,
    planted.id,
    planted.version,
    id(),
    JSON.stringify([first]),
    'Transplant · turn 1 of 3',
    JSON.stringify([{ id: 'turn', text: 'Turn 1 of 3', done: false }]),
  ]);
  assert.deepEqual(await seen(early), ['rows', [first], 3]);
  assert.deepEqual(await proposed(early), []);
  assert.deepEqual(await seen(source), ['rows', 'all', 1]);
  assert.deepEqual(await proposed(source), ['planting a crop']);
});

test('empty places a draft plants again are a transplant of those places alone', async () => {
  const draft = await save(own, { ...garden(lettuces, beans), seedbed: { links, manual: [] } });
  await harvest([first, second]);
  const { document, version } = await current(draft);
  assert.deepEqual(document.seedbed.links, links);
  const again = { ...lettuces, occupiedPlantPositions: [third, first] };
  const replanting = await save(own, { ...document, ...garden(again, beans) }, draft.id, version);
  assert.deepEqual(await proposed(replanting), ['planting a crop']);
  // Only the places the draft plans a plant at.
  await rejectsWith(schedule(replanting, [transplant([first, second])]), 'P4525');
  const [done] = await doWork(replanting, transplant([first]));
  const [area] = (await latestRecord(own)).scene.beds[0].areaPlan.areas;
  assert.deepEqual(area.occupiedPlantPositions, [first, third]);
  assert.deepEqual(await proposed(replanting), []);
  await undo(done);
  assert.deepEqual(await proposed(replanting), ['planting a crop']);
  assert.deepEqual(await seen(replanting), ['rows', [third, first], version + 1]);
});
