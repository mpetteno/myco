/*
 * The number of an area is where it is in the drawing: every scene keeps its areas in that order,
 * and the work that names one follows, planned work its draft and completed work the garden. The
 * numbers are data of the work and of its record: the texts hold the mark `{#}` where the app
 * shows them, and the database never reads a text for a number or writes one again.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, today, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db;
const { one, user, save, record, createGarden, latestRecord, review } = activityCalls(() => db);

const many = async (sql, args) => (await db.query(sql, args)).rows;

const area = (areaId, values = {}) =>
  patternArea('single', { id: areaId, xCm: 0, widthCm: 50, lengthCm: 50, rowCount: 1, ...values });

const left = area('left');
const middle = area('middle', { xCm: 100 });
const right = area('right', { xCm: 200 });
const garden = (areas, size = {}) => ({ ...base, beds: [{ ...bed, ...size, areaPlan: patternPlan(...areas) }] });
const areaIds = (scene) => scene.beds[0].areaPlan.areas.map((item) => item.id);

// The texts as the app saves them: the mark where the number of the area goes, and a person's own words.
const TITLE = 'Planting · Type A · Area {#}';
const ITEMS = ['Plant in Raised bed · Area {#}.', 'Bring the string of Area 9'];

const row = (areaId, more = {}) => ({
  activityType: 'planting',
  plannedDate: '2026-03-03',
  title: TITLE,
  bedId: bed.id,
  areaId,
  workItems: [
    { id: `auto:planting:${areaId}`, text: ITEMS[0], done: false },
    { id: 'mine', text: ITEMS[1], done: false },
  ],
  ...more,
});

// A saved text as the app shows it (`withAreaNumbers` in src/domain/activities/areaMark.ts).
const shown = (text, numbers) => text.replaceAll('{#}', numbers ?? '');

const schedule = async (draft, rows) => {
  const info = await review(draft);
  const call = "select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)";
  const { garden_id: gardenId, id: draftId, version } = draft;
  return many(call, [gardenId, draftId, version, info.baseId, info.baseVersion, id(), JSON.stringify(rows)]);
};

const complete = async (activity, date = '2026-03-03') => {
  const { version } = await one('select version from public.garden_activities where id=$1', [activity.id]);
  const call = "select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true) as result";
  return (await one(call, [activity.garden_id, activity.id, version, id(), date])).result;
};

const undo = async (activity) => {
  const { version } = await one('select version from public.garden_activities where id=$1', [activity.id]);
  return one('select public.undo_garden_activity($1,$2,$3,$4)', [activity.garden_id, activity.id, version, id()]);
};

// What names the area of an activity: its number, the numbers its texts show and those of its record, its
// title and that of its record as they are saved and as they are shown, and its instructions.
const named = async (activity) => {
  const found = await one(
    `select a.area_number, a.area_numbers, a.title, a.version, a.work_items, r.title as record_title,
       r.area_numbers as record_numbers
     from public.garden_activities a left join public.garden_records r on r.id = a.completion_record_id where a.id = $1`,
    [activity.id],
  );
  const { area_number: number, area_numbers: numbers, record_numbers: recordNumbers, version } = found;
  const { title, record_title: recordTitle, work_items: items } = found;
  const texts = { title, recordTitle, items: items.map((item) => item.text) };
  const read = {
    title: shown(title, numbers),
    recordTitle: recordTitle && shown(recordTitle, recordNumbers),
    items: texts.items.map((text) => shown(text, numbers)),
  };
  return { number, numbers, recordNumbers, ...texts, read, version };
};

// The texts stay as they were saved, whatever the number; what is read of them follows it.
const numberedAs = (number, { version, recorded = true }) => ({
  number,
  numbers: `${number}`,
  recordNumbers: recorded ? `${number}` : null,
  title: TITLE,
  recordTitle: recorded ? TITLE : null,
  items: ITEMS,
  read: {
    title: `Planting · Type A · Area ${number}`,
    recordTitle: recorded ? `Planting · Type A · Area ${number}` : null,
    items: [`Plant in Raised bed · Area ${number}.`, 'Bring the string of Area 9'],
  },
  version,
});

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('drafts, records and planned work keep the areas in the order of the drawing', async () => {
  const own = await createGarden(garden([]));
  const draft = await save(own, garden([right, left, middle]));
  assert.deepEqual(areaIds(draft.document), ['left', 'middle', 'right']);
  const [planting] = await schedule(draft, [{ ...row('right'), activityType: 'layout' }]);
  assert.deepEqual(areaIds(planting.planned_snapshot), ['left', 'middle', 'right']);
  const recorded = await record(draft, '2026-03-02');
  assert.deepEqual(areaIds(recorded.scene), ['left', 'middle', 'right']);
});

test('areas one above the other count from the top, and a bed longer than wide counts from the top first', async () => {
  const own = await createGarden(garden([]));
  const below = area('below', { yCm: 60 });
  const wide = await save(own, garden([middle, below, left]));
  assert.deepEqual(areaIds(wide.document), ['left', 'below', 'middle']);
  const long = await save(own, garden([below, middle, left], { widthCm: 200, lengthCm: 250 }));
  assert.deepEqual(areaIds(long.document), ['left', 'middle', 'below']);
});

test('planned work takes the number its area has in the draft', async () => {
  const own = await createGarden(garden([clearedGround(right)]));
  const draft = await save(own, garden([right]));
  const [planting] = await schedule(draft, [row('right')]);
  assert.deepEqual(await named(planting), numberedAs(1, { version: 1, recorded: false }));
  await save(own, garden([right, left]), draft.id, draft.version);
  assert.deepEqual(await named(planting), numberedAs(2, { version: 1, recorded: false }));
});

test('completed work takes the number its area has in the garden, when areas are added, moved or removed', async () => {
  const own = await createGarden(garden([clearedGround(middle)]));
  const draft = await save(own, garden([middle]));
  const [planting] = await schedule(draft, [row('middle')]);
  const done = await complete(planting);
  assert.deepEqual([done.activity.area_number, done.record.title, done.record.area_numbers], [1, TITLE, '1']);

  await record(await save(own, garden([middle, left])), '2026-03-04');
  assert.deepEqual(await named(planting), numberedAs(2, { version: 2 }));

  // A day before the last one changes nothing: the numbers are those of the garden now.
  const { id: lastId, version } = await latestRecord(own);
  await record(await save(own, garden([middle, left, right])), today);
  assert.deepEqual(await named(planting), numberedAs(2, { version: 2 }));
  await record(await save(own, garden([{ ...middle, xCm: 0 }, { ...left, xCm: 150 }, right])), today);
  assert.deepEqual(await named(planting), numberedAs(1, { version: 2 }));
  assert.equal((await one('select version from public.garden_records where id=$1', [lastId])).version, version);

  // Gone from the garden, the area keeps the number it had last.
  await record(await save(own, garden([right])), today);
  assert.deepEqual(await named(planting), numberedAs(1, { version: 2 }));
});

test('work recorded from a draft with more areas is numbered as in the garden, also when it is undone', async () => {
  const own = await createGarden(garden([clearedGround(right)]));
  const draft = await save(own, garden([left, right]));
  const [planting, layout] = await schedule(draft, [
    row('right'),
    { ...row('left'), activityType: 'layout', title: 'Prepare · Area {#}' },
  ]);
  const done = await complete(planting);
  assert.deepEqual([done.activity.title, done.record.title], [TITLE, TITLE]);
  assert.deepEqual([done.activity.area_numbers, done.record.area_numbers], ['1', '1']);
  await complete(layout);
  assert.deepEqual(await named(planting), numberedAs(2, { version: 2 }));
  await undo(layout);
  assert.deepEqual(await named(planting), numberedAs(1, { version: 2 }));
});

test('an imported garden is numbered by the drawing, whatever the order in the file', async () => {
  const own = await createGarden(garden([clearedGround(left), clearedGround(right)]));
  const draft = await save(own, garden([left, right]));
  const [planting] = await schedule(draft, [row('right')]);
  await complete(planting);
  const { data } = await one('select public.export_garden($1) as data', [own]);
  assert.deepEqual([data.activities[0].area_numbers, data.records.at(-1).area_numbers], ['2', '2'], 'in the file');
  const old = structuredClone(data);
  for (const { scene } of old.records) scene.beds[0].areaPlan.areas.reverse();
  Object.assign(old.activities[0], { area_number: 1, area_numbers: '1' });
  Object.assign(old.records.at(-1), { area_numbers: '1' });
  const imported = await one("select * from public.import_garden($1,'UTC',$2)", [id(), old]);
  const [copy] = await many('select id from public.garden_activities where garden_id=$1', [imported.id]);
  assert.deepEqual(areaIds((await latestRecord(imported.id)).scene), ['left', 'right']);
  assert.deepEqual(await named(copy), numberedAs(2, { version: 2 }));
});

test('no text is read for a number: words that name an area are left as they were saved', async () => {
  const own = await createGarden(garden([clearedGround(right)]));
  const draft = await save(own, garden([right]));
  const words = {
    title: 'Planting · Area 1 · Areas 1–2, 4 · Aree 3',
    workRecap: 'Area 1 first, then Areas 2–3',
    workItems: [{ id: 'auto:planting:right', text: 'Plant in Area 1 · Area 1.', done: false }],
  };
  const [planting] = await schedule(draft, [row('right', words)]);
  const saved = () =>
    one(
      `select a.title, a.work_recap, a.work_items, a.area_numbers, r.title as record_title, r.area_numbers as record_numbers
       from public.garden_activities a left join public.garden_records r on r.id = a.completion_record_id where a.id = $1`,
      [planting.id],
    );
  const asSaved = { title: words.title, work_recap: words.workRecap, work_items: words.workItems };
  await save(own, garden([right, left]), draft.id, draft.version);
  assert.deepEqual(await saved(), { ...asSaved, area_numbers: '2', record_title: null, record_numbers: null });
  // Done, it is numbered as the garden, which has what the draft had when the work was planned.
  await complete(planting);
  assert.deepEqual(await saved(), { ...asSaved, area_numbers: '1', record_title: words.title, record_numbers: '1' });
  await record(await save(own, garden([middle, left, right])), today);
  assert.deepEqual(await saved(), { ...asSaved, area_numbers: '3', record_title: words.title, record_numbers: '3' });
});
