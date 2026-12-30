/*
 * Deleting planned work: one planned or cancelled activity for good, also when its draft is gone, and
 * with a draft the work it put in the calendar. Work that is done stays, and so does the garden.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, outsider, owner, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, garden, draft;
const { one, user, save, createGarden, review } = activityCalls(() => db);

const area = patternArea('single', { id: 'bean', xCm: 0, widthCm: 50, lengthCm: 100, rowCount: 1 });

const greenArea = {
  id: 'green',
  name: '',
  kind: 'broadcast',
  purpose: 'green_manure',
  xCm: 60,
  yCm: 0,
  widthCm: 50,
  lengthCm: 100,
  density: 12,
  densityUnit: 'g_m2',
  mulch: [],
  sowing: {
    kind: 'mixture',
    mixture: {
      id: 'cover-mix',
      name: 'Spring cover',
      notes: '',
      version: 1,
      components: [{ crop: area.pattern.crop, percentage: 100 }],
    },
  },
};

const planned = { ...base, beds: [{ ...bed, areaPlan: patternPlan(area, greenArea) }] };

const work = (activityType, plannedDate, values) => ({
  activityType,
  plannedDate,
  title: activityType,
  bedId: bed.id,
  ...values,
});

const planting = work('planting', '2026-03-02', { areaId: 'bean' });

const watering = work('care', '2026-03-03');
const sowing = work('planting', '2026-03-02', { areaId: 'green', greenManureSowing: true });

const cut = work('mulch', '2026-03-08', {
  areaId: 'green',
  greenManureCut: { profile: 'spring', nextCropDate: '2026-03-09' },
});

const schedule = async (...rows) => {
  const { baseId, baseVersion } = await review(draft);
  const args = [garden, draft.id, draft.version, baseId, baseVersion, id(), JSON.stringify(rows)];
  return (await db.query("select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)", args)).rows;
};

const complete = ({ id: activityId, version }) =>
  db.query("select public.complete_garden_activity($1,$2,$3,$4,'2026-03-03','UTC','',true)", [
    garden,
    activityId,
    version,
    id(),
  ]);

const cancel = ({ id: activityId, version, planned_date: date, title }) =>
  one("select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,'','','[]',true)", [
    garden,
    activityId,
    version,
    id(),
    date,
    title,
  ]);

const deleteActivity = ({ id: activityId, version }, gardenId = garden) =>
  db.query('select public.delete_garden_activity($1,$2,$3)', [gardenId, activityId, version]);

const deleteDraft = (withPlanned) =>
  db.query('select public.delete_garden_draft($1,$2,$3,$4)', [garden, draft.id, draft.version, withPlanned]);

const listed = async () =>
  (
    await db.query('select title, status from public.garden_activities where garden_id=$1 order by activity_order', [
      garden,
    ])
  ).rows.map(({ title, status }) => `${title} ${status}`);

before(async () => {
  db = await createDatabase({ today: '2026-03-10', users });
  await seedCatalogue(db);
});

beforeEach(async () => {
  await user(owner);
  garden = await createGarden({ ...base, beds: [bed] });
  draft = await save(garden, planned);
});

after(() => db.close());

test('planned work whose draft was deleted can be deleted, and asking again changes nothing', async () => {
  const [activity] = await schedule(planting);
  await deleteDraft(false);
  assert.deepEqual(await listed(), ['planting planned']);
  await deleteActivity(activity);
  await deleteActivity(activity);
  assert.deepEqual(await listed(), []);
});

test('cancelled work can be deleted, and work of a draft is proposed again', async () => {
  const [activity] = await schedule(planting);
  await deleteActivity(await cancel(activity));
  assert.deepEqual(await listed(), []);
  assert.ok((await review(draft)).proposals.some(({ type }) => type === 'planting'));
});

test('work that is done, or changed since it was read, is not deleted', async () => {
  const [activity] = await schedule(watering);
  await rejectsWith(deleteActivity({ ...activity, version: activity.version + 1 }), '40001');
  await complete(activity);
  const { version } = await one('select version from public.garden_activities where id=$1', [activity.id]);
  await rejectsWith(deleteActivity({ ...activity, version }), '40001');
  assert.deepEqual(await listed(), ['care completed']);
});

test('only people of the garden delete its work', async () => {
  const [activity] = await schedule(watering);
  await user(outsider);
  await rejectsWith(deleteActivity(activity), '42501');
  await user(owner);
  assert.deepEqual(await listed(), ['care planned']);
});

test('a sowing of green manure stays while its cut is planned', async () => {
  const [sown, cutting] = await schedule(sowing, cut);
  await rejectsWith(deleteActivity(sown), 'P4516');
  await deleteActivity(cutting);
  await deleteActivity(sown);
  assert.deepEqual(await listed(), []);
});

test('a draft deleted with its planned work takes the sowing and its cut, and leaves what is done', async () => {
  const [, , care] = await schedule(sowing, cut, watering);
  await complete(care);
  await deleteDraft(true);
  assert.deepEqual(await listed(), ['care completed']);
  assert.equal((await one('select count(*)::int as n from public.garden_drafts where id=$1', [draft.id])).n, 0);
});

test('a draft deleted with its planned work leaves the work of another draft', async () => {
  await schedule(watering);
  const first = draft;
  draft = await save(garden, planned);
  await schedule(planting);
  await deleteDraft(true);
  draft = first;
  assert.deepEqual(await listed(), ['care planned']);
});

test('the app before this migration still deletes a draft, and its planned work stays', async () => {
  await schedule(watering);
  await db.query('select public.delete_garden_draft(p_garden_id=>$1, p_draft_id=>$2, p_expected_version=>$3)', [
    garden,
    draft.id,
    draft.version,
  ]);
  assert.deepEqual(await listed(), ['care planned']);
});
