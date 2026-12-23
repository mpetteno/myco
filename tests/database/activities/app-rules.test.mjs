/*
 * The activity limits the app checks before saving are the limits the database enforces:
 * at the app's limit both sides accept a value, one past it both refuse it.
 */

import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { activityCalls, bed, id, owner, today, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const app = await loadModule('tests/database/activities/app-rules-modules.ts', 'activities-app-rules');
let db, draft;
const { one, save, createGarden, review } = activityCalls(() => db);

// A garden with one bed and an open draft; each test gets its own copy.
const setup = databaseCopies(async () => {
  // The calls of activityCalls read the module's db, so the build uses it too.
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await db.as(owner);
  const garden = await createGarden();
  return {
    db,
    draft: await save(garden, { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed] }),
  };
});

beforeEach(async () => {
  ({ db, draft } = await setup());
  await db.as(owner);
});

afterEach(() => db.close());
after(cleanupModules);

const scheduleCare = async (workRecap) => {
  const info = await review(draft);
  return one('select * from public.schedule_garden_activities($1,$2,$3,$4,$5,$6,$7,$8)', [
    draft.garden_id,
    draft.id,
    draft.version,
    'UTC',
    info.baseId,
    info.baseVersion,
    id(),
    [{ activityType: 'care', plannedDate: today, title: 'Water', bedId: bed.id, workRecap }],
  ]);
};

const reviseRecap = (activity, recap) =>
  one('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
    activity.garden_id,
    activity.id,
    activity.version,
    id(),
    activity.planned_date,
    activity.title,
    '',
    recap,
    '[]',
    false,
  ]);

const recapAt = (length) => 'x'.repeat(length);

test('the app and the database agree on the length of a work recap when scheduling', async () => {
  const limit = app.MAX_WORK_RECAP_LENGTH;
  assert.equal(app.validateWork(recapAt(limit), []), null);
  assert.notEqual(app.validateWork(recapAt(limit + 1), []), null);
  assert.equal((await scheduleCare(recapAt(limit))).work_recap.length, limit);
  await rejectsWith(scheduleCare(recapAt(limit + 1)), '22023');
});

test('the app and the database agree on the length of a work recap when revising', async () => {
  const limit = app.MAX_WORK_RECAP_LENGTH;
  const activity = await scheduleCare('');
  const revised = await reviseRecap(activity, recapAt(limit));
  assert.equal(revised.work_recap.length, limit);
  await rejectsWith(reviseRecap(revised, recapAt(limit + 1)), '22023');
});
