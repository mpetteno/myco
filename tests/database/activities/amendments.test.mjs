/*
 * The materials a preparation or a feeding spreads: planned with the work, changed when it is
 * done, corrected later, and kept with the numbers and the ground of their areas.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import {
  activityCalls,
  base,
  bed,
  id,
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
const { one, user, save, createGarden, review } = activityCalls(() => db);

const area = (areaId, xCm, values) => ({
  ...clearedGround({ ...patternArea('single'), id: areaId, xCm, yCm: 10, widthCm: 60, lengthCm: 100, mulch: [] }),
  ...values,
});

const beds = (areas) => ({ ...base, beds: [{ ...bed, xCm: 50, yCm: 100, areaPlan: patternPlan(...areas) }] });
const first = area('first', 0);
const second = area('second', 80);

const line = (values = {}) => ({
  id: 'mix-compost',
  kind: 'compost',
  name: 'Compost',
  categoryId: 'category',
  grams: 2400,
  fullDose: 4000,
  areaIds: ['second'],
  ...values,
});

// The areas and the ground of `line` as an activity keeps them.
const placed = {
  areas: [{ id: 'second', number: 2 }],
  ground: [{ xCm: 130, yCm: 110, widthCm: 60, lengthCm: 100 }],
};

const kept = ({ areaIds: _, ...values }, where = placed) => ({ ...values, ...where });

const feeding = (amendments, values = {}) => ({
  activityType: 'care',
  bedId: bed.id,
  plannedDate: plantingDate,
  title: 'Feed the bed',
  amendments,
  ...values,
});

const schedule = async (draft, row) => {
  const info = await review(draft);
  const request = [draft.garden_id, draft.id, draft.version, info.baseId, info.baseVersion, id(), [row]];
  return one("select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)", request);
};

const complete = (activity, amendments = null, request = id()) =>
  one(
    `select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true,
      p_amendments => $6)->'activity')).*`,
    [
      activity.garden_id,
      activity.id,
      activity.version,
      request,
      plantingDate,
      amendments && JSON.stringify(amendments),
    ],
  );

const correct = (activity, amendments, { request = id(), version = activity.version } = {}) =>
  one('select * from public.save_garden_amendments($1,$2,$3,$4,$5)', [
    activity.garden_id,
    activity.id,
    version,
    request,
    JSON.stringify(amendments),
  ]);

const add = (garden, work, done) =>
  one("select * from public.add_garden_activity($1,$2,'UTC',$3,$4)", [garden, id(), work, done]);

let draft;

before(async () => {
  db = await createDatabase({ today, users });
  await seedCatalogue(db);
  await user(owner);
  draft = await save(await createGarden(beds([first, second])), beds([first, second]));
});

after(() => db.close());

test('scheduled materials keep the number and the ground of their areas, and no area is the whole bed', async () => {
  const whole = line({ id: 'whole', kind: 'soil_amendment', name: 'Lime', areaIds: [], fullDose: undefined });
  const activity = await schedule(draft, feeding([line(), whole]));
  const { areaIds: _, ...plain } = JSON.parse(JSON.stringify(whole));
  assert.deepEqual(activity.amendments, [
    kept(line()),
    { ...plain, areas: [], ground: [{ xCm: 50, yCm: 100, widthCm: 250, lengthCm: 150 }] },
  ]);
  assert.deepEqual(activity.completed_amendments, []);
  const { related } = await review(draft);
  assert.deepEqual(related.find((row) => row.id === activity.id).amendments, activity.amendments);
});

test('done without changes the planned materials were spread; given amounts take their place', async () => {
  const asPlanned = await complete(await schedule(draft, feeding([line()])));
  assert.deepEqual(asPlanned.completed_amendments, asPlanned.amendments);
  const planned = await schedule(draft, feeding([line()]));
  const request = id();
  const done = await complete(planned, [line({ grams: 3000 })], request);
  assert.deepEqual(done.completed_amendments, [kept(line({ grams: 3000 }))]);
  assert.equal(done.amendments[0].grams, 2400, 'what was planned stays');
  assert.deepEqual(await complete(planned, [line({ grams: 3000 })], request), done, 'a retry answers the same');
  await rejectsWith(complete(planned, [line({ grams: 1 })], request), '22023');
  assert.deepEqual((await complete(await schedule(draft, feeding([line()])), [])).completed_amendments, []);
});

test('the materials of planned work and of work done are corrected, also where there were none', async () => {
  const planned = await schedule(draft, feeding(undefined));
  assert.deepEqual(planned.amendments, []);
  const request = id();
  const changed = await correct(planned, [line()], { request });
  assert.deepEqual(changed.amendments, [kept(line())]);
  assert.deepEqual(await correct(planned, [line()], { request }), changed);
  await rejectsWith(correct(planned, [line()]), '40001');
  const done = await complete(await correct(changed, []));
  const corrected = await correct(done, [line({ areaIds: ['second', 'first'] })]);
  assert.deepEqual(corrected.amendments, []);
  assert.deepEqual(corrected.completed_amendments[0].areas, [
    { id: 'first', number: 1 },
    { id: 'second', number: 2 },
  ]);
  await user(outsider);
  await rejectsWith(correct(corrected, []), '42501');
  await user(owner);
});

test('care added without a draft spreads materials on the bed as last recorded', async () => {
  const { bedId, plannedDate, title } = feeding();
  const work = { activityType: 'care', bedId, plannedDate, title, amendments: [line()] };
  const done = await add(draft.garden_id, work, true);
  assert.deepEqual([done.amendments, done.completed_amendments], [[kept(line())], [kept(line())]]);
  const planned = await add(draft.garden_id, work, false);
  assert.deepEqual([planned.amendments, planned.completed_amendments], [[kept(line())], []]);
  const corrected = await correct(done, [line({ grams: 10 })]);
  assert.equal(corrected.completed_amendments[0].grams, 10);
  await rejectsWith(add(draft.garden_id, { ...work, activityType: 'other' }, true), '22023');
  await rejectsWith(add(draft.garden_id, { ...work, bedId: '' }, true), '22023');
});

test('materials that are not well formed, or on work that spreads none, are refused', async () => {
  for (const wrong of [
    { grams: 0 },
    { grams: '5' },
    { kind: 'gravel' },
    { name: ' ' },
    { fullDose: -1 },
    { areaIds: ['gone'] },
    { areaIds: ['second', 'second'] },
    { areaIds: null },
    { color: 'red' },
  ])
    await rejectsWith(schedule(draft, feeding([line(wrong)])), '22023', JSON.stringify(wrong));
  await rejectsWith(schedule(draft, feeding([line(), line()])), '22023');
  await rejectsWith(schedule(draft, feeding([line()], { activityType: 'harvest' })), '22023');
  await rejectsWith(schedule(draft, feeding([line({ areaIds: [] })], { bedId: '' })), '22023');
});
