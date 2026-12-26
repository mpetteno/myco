/*
 * The photo of work done: sent with the activity or the record, or added, changed and taken away
 * afterwards. A photo is of one work only, is read by who can open the garden, and is left for
 * cleanup when nothing shows it any more.
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import {
  activityCalls,
  base,
  bed,
  editor,
  id,
  outsider,
  owner,
  today,
  users,
} from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, garden;

const { one, user, save, createGarden, latestRecord, review } = activityCalls(() => db);
const planted = { ...patternArea('single'), xCm: 0, widthCm: 100, lengthCm: 100 };
const crop = planted.pattern.crop;

const setup = databaseCopies(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
  garden = await createGarden({ ...base, beds: [{ ...bed, areaPlan: patternPlan(planted) }] });
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  return { db, garden };
});

beforeEach(async () => {
  ({ db, garden } = await setup());
  await user(owner);
});

afterEach(() => db.close());

const reserve = (photo) => one('select public.stage_note_photo($1,$2)', [garden, photo]);

// A photo uploaded for the garden, not yet of anything: its path.
async function stored() {
  const photo = id();
  await reserve(photo);
  await db.query("insert into storage.objects(bucket_id,name) values('garden-note-images',$1)", [`${garden}/${photo}`]);
  return `${garden}/${photo}`;
}

const readable = async (path) => !!(await one('select name from storage.objects where name=$1', [path]));

// Read as the superuser, then back to the owner.
async function uploadState(path) {
  await db.as();
  const { state } = await one('select state from public.photo_uploads where path=$1', [path]);
  await user(owner);
  return state;
}

const photos = async () =>
  (
    await db.query('select photo_path, activity_id, record_id from public.garden_work_photos where garden_id=$1', [
      garden,
    ])
  ).rows;

const savePhoto = (work, expected, path) =>
  one('select public.save_garden_work_photo($1,$2,$3,$4,$5)', [
    garden,
    work.activity ?? null,
    work.record ?? null,
    expected,
    path,
  ]);

const care = { activityType: 'care', plannedDate: today, title: 'Water', bedId: bed.id };

async function planned() {
  const draft = await save(garden, (await latestRecord(garden)).scene);
  const info = await review(draft);
  return one("select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)", [
    garden,
    draft.id,
    draft.version,
    info.baseId,
    info.baseVersion,
    id(),
    JSON.stringify([care]),
  ]);
}

const complete = async (activity, photo = null, request = id()) =>
  (
    await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true,null,$6) as result", [
      garden,
      activity.id,
      activity.version,
      request,
      today,
      photo,
    ])
  ).result.activity;

async function harvest(photo = null, request = id()) {
  const seen = await latestRecord(garden);
  const at = seen.plant_outcome
    ? [seen.plant_outcome.layoutId, seen.plant_outcome.layoutVersion]
    : [seen.id, seen.version];
  return one("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,'picked','Pick','',$9)", [
    garden,
    ...at,
    request,
    today,
    bed.id,
    planted.id,
    JSON.stringify([{ cropKey: crop.id, positions: ['0:0:0'], weightGrams: 100 }]),
    photo,
  ]);
}

test('an activity completed with a photo keeps it, and sending it again changes nothing', async () => {
  const activity = await planned();
  const path = await stored();
  const request = id();
  const done = await complete(activity, path, request);
  assert.deepEqual(await photos(), [{ photo_path: path, activity_id: activity.id, record_id: null }]);
  assert.equal(await uploadState(path), 'attached');
  assert.deepEqual(await complete(activity, path, request), done);
  assert.equal((await photos()).length, 1);
  // The same request with another photo is another request.
  await rejectsWith(complete(activity, await stored(), request), '22023');
});

test('work is not recorded without the photo that was sent with it', async () => {
  const activity = await planned();
  const photo = id();
  await reserve(photo);
  await rejectsWith(complete(activity, `${garden}/${photo}`), 'P4631');
  assert.equal((await one('select status from public.garden_activities where id=$1', [activity.id])).status, 'planned');
  const { id: before } = await latestRecord(garden);
  await rejectsWith(harvest(`${garden}/${photo}`), 'P4631');
  assert.equal((await latestRecord(garden)).id, before);
});

test('an activity recorded at once from a draft keeps its photo', async () => {
  const draft = await save(garden, (await latestRecord(garden)).scene);
  const info = await review(draft);
  const path = await stored();
  const request = id();
  const record = () =>
    one("select public.record_garden_activity($1,$2,$3,'UTC',$4,$5,$6,$7,$8,'',true,null,$9) as result", [
      garden,
      draft.id,
      draft.version,
      info.baseId,
      info.baseVersion,
      request,
      JSON.stringify(care),
      today,
      path,
    ]);
  const { activity } = (await record()).result;
  assert.deepEqual(await photos(), [{ photo_path: path, activity_id: activity.id, record_id: null }]);
  assert.equal((await record()).result.activity.id, activity.id);
});

test('a harvest, a whole draft and a seedbed loss are recorded with their photo', async () => {
  const harvestPath = await stored();
  const request = id();
  const picked = await harvest(harvestPath, request);
  assert.equal((await harvest(harvestPath, request)).id, picked.id);

  const draftPath = await stored();
  const draft = await save(garden, base);
  const whole = await one("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,'Whole','',null,'UTC',$7)", [
    garden,
    draft.id,
    draft.version,
    id(),
    id(),
    today,
    draftPath,
  ]);
  const seeds = await save(garden, { ...base, seedbed: { links: [], manual: [{ crop, seeds: 6 }] } });
  const info = await review(seeds);
  const sowing = await one("select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)", [
    garden,
    seeds.id,
    seeds.version,
    info.baseId,
    info.baseVersion,
    id(),
    JSON.stringify([
      {
        activityType: 'seedbed_sowing',
        plannedDate: today,
        title: 'Sow',
        seedbedLines: [{ crop, planned: 6, buffer: 6, sources: [] }],
      },
    ]),
  ]);
  await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true,$6)", [
    garden,
    sowing.id,
    sowing.version,
    id(),
    today,
    JSON.stringify([{ actual: 6, lost: 0, discarded: 0 }]),
  ]);
  const lossPath = await stored();
  const loss = await one(
    "select * from public.record_garden_seedbed_adjustment($1,$2,'seedbed_loss',$3,'UTC',$4,1,'Slugs','',$5)",
    [garden, id(), today, crop.id, lossPath],
  );
  assert.deepEqual(
    Object.fromEntries((await photos()).map((row) => [row.photo_path, row.activity_id ?? row.record_id])),
    { [harvestPath]: picked.id, [draftPath]: whole.id, [lossPath]: loss.id },
  );
});

test('a photo is added after the work, replaced and taken away, without a new version of the work', async () => {
  const { id: activity } = await complete(await planned());
  const { id: record } = await harvest();
  const versions = () =>
    one(
      `select (select version from public.garden_activities where id=$1) as activity,
        (select version from public.garden_records where id=$2) as record`,
      [activity, record],
    );
  const before = await versions();
  for (const work of [{ activity }, { record }]) {
    const first = await stored();
    await savePhoto(work, null, first);
    await savePhoto(work, null, first);
    const second = await stored();
    await savePhoto(work, first, second);
    assert.deepEqual(
      (await photos()).map((row) => row.photo_path),
      [second],
    );
    assert.equal(await uploadState(first), 'retired');
    // Someone who still sees the first photo, or none, does not take away the second.
    await rejectsWith(savePhoto(work, first, null), '40001');
    await rejectsWith(savePhoto(work, null, await stored()), '40001');
    await savePhoto(work, second, null);
    await savePhoto(work, second, null);
    assert.deepEqual(await photos(), []);
    assert.equal(await uploadState(second), 'retired');
  }
  assert.deepEqual(await versions(), before);
});

test('only finished work takes a photo, and each photo is of one work', async () => {
  const activity = await planned();
  const path = await stored();
  await rejectsWith(savePhoto({ activity: activity.id }, null, path), 'P0002');
  await rejectsWith(savePhoto({ record: id() }, null, path), 'P0002');
  await rejectsWith(savePhoto({}, null, path), '22023');
  const { id: record } = await harvest();
  await rejectsWith(savePhoto({ record, activity: activity.id }, null, path), '22023');
  await savePhoto({ record }, null, path);
  await complete(activity);
  await rejectsWith(savePhoto({ activity: activity.id }, null, path), 'P4631');
});

test('the photo of a record goes with it, and the photo of an activity stays when its record is deleted', async () => {
  const path = await stored();
  const picked = await harvest(path);
  await one('select public.delete_garden_record($1,$2,$3,$4)', [garden, picked.id, picked.version, id()]);
  assert.deepEqual(await photos(), []);
  assert.equal(await uploadState(path), 'retired');
  await rejectsWith(savePhoto({ record: picked.id }, null, await stored()), 'P0002');

  const kept = await stored();
  const { id: activity, completion_record_id: record } = await complete(await planned(), kept);
  if (record) await one('select public.delete_garden_record($1,$2,1,$3)', [garden, record, id()]);
  assert.deepEqual(await photos(), [{ photo_path: kept, activity_id: activity, record_id: null }]);
});

test('who can open the garden sees and changes its photos, and nobody else', async () => {
  const path = await stored();
  assert.equal(await readable(path), false, 'an uploaded photo is of nothing yet');
  const { id: activity } = await complete(await planned(), path);
  await user(editor);
  assert.equal(await readable(path), true);
  const theirs = await stored();
  await savePhoto({ activity }, path, theirs);
  await user(outsider);
  assert.equal(await readable(theirs), false);
  assert.deepEqual(await photos(), []);
  await rejectsWith(savePhoto({ activity }, theirs, null), '42501');
  await user(owner);
  assert.equal(await readable(theirs), true);
  await rejectsWith(db.query('delete from public.garden_work_photos'), '42501');
  await db.query('select public.unshare_garden($1,$2)', [garden, editor]);
  await user(editor);
  assert.equal(await readable(theirs), false);
});
