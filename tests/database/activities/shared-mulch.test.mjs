/*
 * A mulch that several areas of a bed share is one activity: it changes those areas and no other,
 * and its title follows their numbers in the drawing.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, today, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db;
const { one, user, save, record, createGarden, latestRecord, review } = activityCalls(() => db);

const many = async (sql, args) => (await db.query(sql, args)).rows;

const straw = (areaId) => [
  { id: `straw-${areaId}`, material: { id: 'straw', name: 'Straw', notes: '', version: 1, estimateMode: 'bulk' } },
];

const area = (areaId, xCm, values = {}) => ({
  ...patternArea('single', { id: areaId, xCm, widthCm: 50, lengthCm: 50, rowCount: 1 }),
  ...values,
});

const garden = (...areas) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }] });

// Three areas as recorded, and a draft that mulches each of them.
async function mulchedDraft() {
  const ids = [
    ['a', 0],
    ['b', 60],
    ['c', 120],
  ];
  const own = await createGarden(garden(...ids.map(([name, xCm]) => clearedGround(area(name, xCm)))));
  const areas = ids.map(([name, xCm]) => area(name, xCm, { mulch: straw(name) }));
  return { own, areas, draft: await save(own, garden(...areas)) };
}

// The texts as the app saves them: the mark where the numbers of the areas go.
const row = (areaIds) => ({
  activityType: 'mulch',
  plannedDate: '2026-03-03',
  title: 'Pacciamatura · Aree {#}',
  bedId: bed.id,
  areaIds,
  workItems: [{ id: 'auto:mulch:bed', text: 'Paglia in Proda · Aree {#}: 30 m²', done: false }],
});

const schedule = async (draft, rows) => {
  const info = await review(draft);
  const call = "select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)";
  const { garden_id: gardenId, id: draftId, version } = draft;
  return many(call, [gardenId, draftId, version, info.baseId, info.baseVersion, id(), JSON.stringify(rows)]);
};

const complete = async ({ garden_id: gardenId, id: activityId, version }) =>
  (
    await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true) as result", [
      gardenId,
      activityId,
      version,
      id(),
      '2026-03-03',
    ])
  ).result;

// The texts of an activity and of its record as the app shows them, with the numbers each keeps where
// its text holds their mark (`withAreaNumbers` in src/domain/activities/areaMark.ts), and as they are saved.
const named = async (activity) => {
  const found = await one(
    `select a.title, a.work_items->0->>'text' as work, a.area_numbers, r.title as record, r.area_numbers as record_numbers
     from public.garden_activities a left join public.garden_records r on r.id = a.completion_record_id where a.id = $1`,
    [activity.id],
  );
  const { title, work, record, area_numbers: numbers, record_numbers: recordNumbers } = found;
  const shown = (text, said) => text?.replaceAll('{#}', said ?? '') ?? null;
  return {
    title: shown(title, numbers),
    work: shown(work, numbers),
    record: shown(record, recordNumbers),
    saved: [title, work, record],
  };
};

const saved = (recorded) => [
  'Pacciamatura · Aree {#}',
  'Paglia in Proda · Aree {#}: 30 m²',
  recorded ? 'Pacciamatura · Aree {#}' : null,
];

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('it mulches its areas and leaves the others to their own work', async () => {
  const { own, draft } = await mulchedDraft();
  const [activity] = await schedule(draft, [row(['b', 'c'])]);
  assert.equal(activity.area_id, null);
  assert.deepEqual(
    activity.activity_changes.map((change) => change.area),
    ['b', 'c'],
  );
  // The area left out is still to do; those planned cannot be planned twice.
  await rejectsWith(schedule(draft, [row(['a', 'c'])]), 'P4513');
  await complete(activity);
  const { scene } = await latestRecord(own);
  assert.deepEqual(
    scene.beds[0].areaPlan.areas.map((item) => [item.id, item.mulch.length]),
    [
      ['a', 0],
      ['b', 1],
      ['c', 1],
    ],
  );
  const { proposals } = await review(draft);
  assert.deepEqual(
    proposals.filter(({ type }) => type === 'mulch').map(({ areaId }) => areaId),
    ['a'],
  );
});

test('it is refused with an area that needs no mulch, with no area, and for other work', async () => {
  const { draft } = await mulchedDraft();
  await rejectsWith(schedule(draft, [row(['a', 'gone'])]), '22023');
  await rejectsWith(schedule(draft, [row([])]), '22023');
  await rejectsWith(schedule(draft, [{ ...row(['a', 'b']), areaId: 'a' }]), '22023');
  await rejectsWith(schedule(draft, [{ ...row(['a', 'b']), activityType: 'planting' }]), '22023');
});

test('its title, its instructions and its record show the numbers of its areas, which follow them', async () => {
  const { own, areas, draft } = await mulchedDraft();
  const [a, b, c] = areas;
  const [activity] = await schedule(draft, [row(['a', 'c'])]);
  assert.deepEqual(await named(activity), {
    title: 'Pacciamatura · Aree 1, 3',
    work: 'Paglia in Proda · Aree 1, 3: 30 m²',
    record: null,
    saved: saved(false),
  });
  // In the draft the area between them moves to the end.
  const moved = await save(own, garden(a, { ...b, xCm: 180 }, c), draft.id, draft.version);
  assert.equal((await named(activity)).title, 'Pacciamatura · Aree 1–2');

  const { activity: done } = await complete(activity);
  // The garden still has the area between them.
  assert.deepEqual(await named(done), {
    title: 'Pacciamatura · Aree 1, 3',
    work: 'Paglia in Proda · Aree 1, 3: 30 m²',
    record: 'Pacciamatura · Aree 1, 3',
    saved: saved(true),
  });
  await record(moved, today);
  assert.deepEqual(await named(done), {
    title: 'Pacciamatura · Aree 1–2',
    work: 'Paglia in Proda · Aree 1–2: 30 m²',
    record: 'Pacciamatura · Aree 1–2',
    saved: saved(true),
  });
});
