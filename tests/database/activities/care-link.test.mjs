/*
 * Care on a bed that carries out a care rule of the catalogue: the activity names the rule as
 * first written, the crops it is done for and the areas of its bed, and keeps them.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, plantingDate, today, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, garden, crop, rule, ownVersion;
const { one, user, createGarden } = activityCalls(() => db);

const area = (areaId, xCm) =>
  clearedGround({ ...patternArea('single'), id: areaId, xCm, yCm: 10, widthCm: 60, lengthCm: 100, mulch: [] });

const beds = { ...base, beds: [{ ...bed, areaPlan: patternPlan(area('first', 0), area('second', 80)) }] };

const link = (values = {}) => ({ ruleId: rule, cropIds: [crop], areaIds: ['first', 'second'], ...values });

const care = (values = {}) => ({
  activityType: 'care',
  bedId: bed.id,
  plannedDate: plantingDate,
  title: 'Top dressing · Tomato',
  care: link(),
  ...values,
});

const add = (work, { done = false, request = id() } = {}) =>
  one("select * from public.add_garden_activity($1,$2,'UTC',$3,$4)", [garden, request, work, done]);

before(async () => {
  db = await createDatabase({ today, users });
  await seedCatalogue(db);
  const made = async (sql, params) => (await db.query(sql, params)).rows[0].id;
  const family = await made("insert into public.plant_families(name) values('Solanaceae') returning id");
  crop = await made("insert into public.crops(name,family_id) values('Tomato',$1) returning id", [family]);
  rule = await made(
    "insert into public.care_rules(family_id,kind,name,start_days) values($1,'feeding','Top dressing',21) returning id",
    [family],
  );
  ownVersion = await made(
    "insert into public.care_rules(crop_id,replaces_id,kind,name) values($1,$2,'feeding','Tomato feed') returning id",
    [crop, rule],
  );
  await user(owner);
  garden = await createGarden(beds);
});

after(() => db.close());

test('care added for a care rule keeps the rule, its crops and its areas, planned or done, and through its changes', async () => {
  const request = id();
  const planned = await add(care(), { request });
  assert.deepEqual(planned.care, link());
  assert.deepEqual([planned.status, planned.bed_name], ['planned', bed.name]);
  assert.deepEqual(await add(care(), { request }), planned);
  // Other crops or areas under the same request are another activity.
  await rejectsWith(add(care({ care: link({ areaIds: ['first'] }) }), { request }), '22023');

  const moved = await one('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
    garden,
    planned.id,
    planned.version,
    id(),
    today,
    planned.title,
    'After the rain',
    '',
    '[]',
    false,
  ]);
  assert.deepEqual(moved.care, link());
  const done = await add(care({ care: link({ areaIds: ['second'] }) }), { done: true });
  assert.deepEqual([done.status, done.care.areaIds], ['completed', ['second']]);
  // Without a care rule the work is care as before.
  assert.equal((await add(care({ care: undefined }))).care, null);
  assert.equal((await add(care({ care: null }))).care, null);
});

test('the care of an activity is a rule first written, for crops and on areas of its bed, of care on a bed only', async () => {
  await rejectsWith(add(care({ activityType: 'other' })), '22023');
  await rejectsWith(add(care({ bedId: undefined })), '22023');
  // A crop's own version of a rule is the same care: the activity names the rule it replaces.
  await rejectsWith(add(care({ care: link({ ruleId: ownVersion }) })), '22023');
  await rejectsWith(add(care({ care: link({ ruleId: id() }) })), '22023');
  await rejectsWith(add(care({ care: link({ areaIds: ['first', 'elsewhere'] }) })), '22023');
  const malformed = [
    link({ ruleId: 'top-dressing' }),
    link({ ruleId: undefined }),
    link({ cropIds: [] }),
    link({ areaIds: [] }),
    link({ areaIds: ['first', 'first'] }),
    link({ cropIds: [crop, 7] }),
    link({ cropIds: crop }),
    link({ areaIds: [' '] }),
    link({ done: true }),
    // The first step is not named, and there is no third.
    link({ step: 1 }),
    link({ step: 3 }),
    link({ step: '2' }),
    [],
    'feeding',
  ];
  for (const wrong of malformed) await rejectsWith(add(care({ care: wrong })), '22023');
  await rejectsWith(
    add(care({ care: link({ areaIds: Array.from({ length: 201 }, (_, n) => `area-${n}`) }) })),
    '22023',
  );
});

test('the care of an activity stays as it was added, and the table takes it only for care on a bed', async () => {
  const activity = await add(care());
  const plain = await add(care({ care: undefined, bedId: undefined, title: 'Check the nets' }));
  await db.as(null);
  const set = (row, value) => db.query('update public.garden_activities set care=$2 where id=$1', [row.id, value]);
  await rejectsWith(set(activity, link({ areaIds: ['first'] })), '22023');
  await rejectsWith(set(activity, null), '22023');
  await db.exec('alter table public.garden_activities disable trigger garden_activities_protect');
  await rejectsWith(set(plain, link()), '23514');
  await rejectsWith(set(activity, { ruleId: rule }), '23514');
  await db.exec('alter table public.garden_activities enable trigger garden_activities_protect');
  await user(owner);
});

test('the care of an activity can be the second step of a care done in two', async () => {
  const second = await add(care({ care: link({ step: 2 }) }));
  assert.deepEqual(second.care, link({ step: 2 }));
});
