/*
 * The photos of work done, up to three: sent with the activity or the record, or added and taken
 * away afterwards. A photo is of one work only, is read by who can open the garden, and is left for
 * cleanup when nothing shows it any more. A day of work has photos of its own, of the garden and of each bed.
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
    await db.query(
      `select photo_path, activity_id, record_id from public.garden_work_photos where garden_id=$1
       order by activity_id, record_id, photo_order`,
      [garden],
    )
  ).rows;

const paths = async () => (await photos()).map((row) => row.photo_path);

const savePhotos = (work, expected, wanted) =>
  one('select public.save_garden_work_photos($1,$2,$3,$4,$5)', [
    garden,
    work.activity ?? null,
    work.record ?? null,
    expected,
    wanted,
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

const complete = async (activity, sent = [], request = id()) =>
  (
    await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true,null,$6) as result", [
      garden,
      activity.id,
      activity.version,
      request,
      today,
      sent,
    ])
  ).result.activity;

async function harvest(sent = [], request = id()) {
  const seen = await latestRecord(garden);
  const at = seen.plant_outcome
    ? [seen.plant_outcome.layoutId, seen.plant_outcome.layoutVersion]
    : [seen.id, seen.version];
  return one("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,'picked','Pick','',$8)", [
    garden,
    ...at,
    request,
    today,
    bed.id,
    JSON.stringify([{ cropKey: crop.id, areas: [{ areaId: planted.id, positions: ['0:0:0'] }], weightGrams: 100 }]),
    sent,
  ]);
}

test('an activity completed with photos keeps them in order, and sending it again changes nothing', async () => {
  const activity = await planned();
  const sent = [await stored(), await stored(), await stored()].toSorted().toReversed();
  const request = id();
  const done = await complete(activity, sent, request);
  assert.deepEqual(
    await photos(),
    sent.map((path) => ({ photo_path: path, activity_id: activity.id, record_id: null })),
  );
  for (const path of sent) assert.equal(await uploadState(path), 'attached');
  assert.deepEqual(await complete(activity, sent, request), done);
  assert.equal((await photos()).length, 3);
  // The same request with other photos is another request.
  await rejectsWith(complete(activity, sent.slice(1), request), '22023');
});

test('work is not recorded without every photo that was sent with it, nor with more than three', async () => {
  const activity = await planned();
  const photo = id();
  await reserve(photo);
  await rejectsWith(complete(activity, [await stored(), `${garden}/${photo}`]), 'P4631');
  const four = [await stored(), await stored(), await stored(), await stored()];
  await rejectsWith(complete(activity, four), '23514');
  assert.equal((await one('select status from public.garden_activities where id=$1', [activity.id])).status, 'planned');
  const { id: before } = await latestRecord(garden);
  await rejectsWith(harvest([`${garden}/${photo}`]), 'P4631');
  assert.equal((await latestRecord(garden)).id, before);
  assert.deepEqual(await photos(), []);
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
      [path],
    ]);
  const { activity } = (await record()).result;
  assert.deepEqual(await photos(), [{ photo_path: path, activity_id: activity.id, record_id: null }]);
  assert.equal((await record()).result.activity.id, activity.id);
});

test('a harvest, a whole draft and a seedbed loss are recorded with their photo', async () => {
  const harvestPath = await stored();
  const request = id();
  const picked = await harvest([harvestPath], request);
  assert.equal((await harvest([harvestPath], request)).id, picked.id);

  const draftPath = await stored();
  const draft = await save(garden, base);
  const whole = await one("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,'Whole','',null,'UTC',$7)", [
    garden,
    draft.id,
    draft.version,
    id(),
    id(),
    today,
    [draftPath],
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
    [garden, id(), today, crop.id, [lossPath]],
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
    await savePhotos(work, [], [first]);
    await savePhotos(work, [], [first]);
    const second = await stored();
    await savePhotos(work, [first], [second]);
    assert.deepEqual(await paths(), [second]);
    assert.equal(await uploadState(first), 'retired');
    // Someone who still sees the first photo, or none, does not take away the second.
    await rejectsWith(savePhotos(work, [first], []), '40001');
    await rejectsWith(savePhotos(work, [], [await stored()]), '40001');
    await savePhotos(work, [second], []);
    await savePhotos(work, [second], []);
    assert.deepEqual(await photos(), []);
    assert.equal(await uploadState(second), 'retired');
  }
  assert.deepEqual(await versions(), before);
});

test('photos already there stay and move up, and no more than three fit', async () => {
  const [a, b, c, d] = [await stored(), await stored(), await stored(), await stored()];
  const { id: activity } = await complete(await planned(), [a, b, c]);
  await savePhotos({ activity }, [a, b, c], [b, c, d]);
  assert.deepEqual(await paths(), [b, c, d]);
  assert.equal(await uploadState(a), 'retired');
  assert.equal(await uploadState(b), 'attached');
  await savePhotos({ activity }, [b, c, d], [d, b, c]);
  assert.deepEqual(await paths(), [d, b, c]);
  // Photos that are the same but in another order were changed too.
  await rejectsWith(savePhotos({ activity }, [b, c, d], [b]), '40001');
  await rejectsWith(savePhotos({ activity }, [d, b, c], [d, b, c, await stored()]), '23514');
  await rejectsWith(savePhotos({ activity }, [d, b, c], null), '22023');
  // A photo that did not upload changes nothing.
  await rejectsWith(savePhotos({ activity }, [d, b, c], [d, `${garden}/${id()}`]), 'P4631');
  assert.deepEqual(await paths(), [d, b, c]);
});

test('only finished work takes a photo, and each photo is of one work', async () => {
  const activity = await planned();
  const path = await stored();
  await rejectsWith(savePhotos({ activity: activity.id }, [], [path]), 'P0002');
  await rejectsWith(savePhotos({ record: id() }, [], [path]), 'P0002');
  await rejectsWith(savePhotos({}, [], [path]), '22023');
  const { id: record } = await harvest();
  await rejectsWith(savePhotos({ record, activity: activity.id }, [], [path]), '22023');
  await savePhotos({ record }, [], [path]);
  await complete(activity);
  await rejectsWith(savePhotos({ activity: activity.id }, [], [path]), 'P4631');
});

test('the photo of a record goes with it, and the photo of an activity stays when its record is deleted', async () => {
  const path = await stored();
  const picked = await harvest([path]);
  await one('select public.delete_garden_record($1,$2,$3,$4)', [garden, picked.id, picked.version, id()]);
  assert.deepEqual(await photos(), []);
  assert.equal(await uploadState(path), 'retired');
  await rejectsWith(savePhotos({ record: picked.id }, [], [await stored()]), 'P0002');

  const kept = await stored();
  const { id: activity, completion_record_id: record } = await complete(await planned(), [kept]);
  if (record) await one('select public.delete_garden_record($1,$2,1,$3)', [garden, record, id()]);
  assert.deepEqual(await photos(), [{ photo_path: kept, activity_id: activity, record_id: null }]);
});

test('who can open the garden sees and changes its photos, and nobody else', async () => {
  const path = await stored();
  assert.equal(await readable(path), false, 'an uploaded photo is of nothing yet');
  const { id: activity } = await complete(await planned(), [path]);
  await user(editor);
  assert.equal(await readable(path), true);
  const theirs = await stored();
  await savePhotos({ activity }, [path], [theirs]);
  await user(outsider);
  assert.equal(await readable(theirs), false);
  assert.deepEqual(await photos(), []);
  await rejectsWith(savePhotos({ activity }, [theirs], []), '42501');
  await user(owner);
  assert.equal(await readable(theirs), true);
  await rejectsWith(db.query('delete from public.garden_work_photos'), '42501');
  await db.query('select public.unshare_garden($1,$2)', [garden, editor]);
  await user(editor);
  assert.equal(await readable(theirs), false);
});

const dayPhotos = async () =>
  (
    await db.query(
      `select photo_path, bed_id from public.garden_day_photos where garden_id=$1 order by bed_id nulls first, photo_order`,
      [garden],
    )
  ).rows.map((row) => [row.photo_path, row.bed_id]);

const saveDay = (expected, wanted, { on = today, bedId = null } = {}) =>
  one('select public.save_garden_day_photos($1,$2,$3,$4,$5)', [garden, on, bedId, expected, wanted]);

test('a day of work takes photos of the garden and of each bed, three each', async () => {
  await complete(await planned());
  const [a, b, c, d, e] = [await stored(), await stored(), await stored(), await stored(), await stored()];
  await saveDay([], [a, b, c]);
  await saveDay([], [a, b, c]);
  await saveDay([], [d], { bedId: bed.id });
  assert.deepEqual(await dayPhotos(), [
    [a, null],
    [b, null],
    [c, null],
    [d, bed.id],
  ]);
  assert.equal(await uploadState(a), 'attached');
  await rejectsWith(saveDay([a, b, c], [a, b, c, e]), '23514');
  await rejectsWith(saveDay([a], [e]), '40001');
  await saveDay([a, b, c], [c, e]);
  assert.deepEqual(await dayPhotos(), [
    [c, null],
    [e, null],
    [d, bed.id],
  ]);
  assert.equal(await uploadState(a), 'retired');
  await rejectsWith(saveDay([], [c], { bedId: 'other-bed' }), 'P0002');
  await rejectsWith(saveDay([c, e], null), '22023');
  await rejectsWith(saveDay([], [], { on: null }), '22023');
});

test('a day without work takes no new photo, and keeps the ones it has', async () => {
  const path = await stored();
  await rejectsWith(saveDay([], [path], { on: '2020-01-01' }), 'P0002');
  // The garden's first record is of a day: once it is the only work and goes, its photos stay.
  const picked = await harvest();
  await db.as();
  await db.query("update public.garden_records set record_date='2020-01-01' where id=$1", [picked.id]);
  await user(owner);
  await saveDay([], [path], { on: '2020-01-01' });
  await one('select public.delete_garden_record($1,$2,$3,$4)', [garden, picked.id, picked.version, id()]);
  assert.deepEqual(await dayPhotos(), [[path, null]]);
  await rejectsWith(saveDay([path], [path, await stored()], { on: '2020-01-01' }), 'P0002');
  await saveDay([path], [], { on: '2020-01-01' });
  assert.deepEqual(await dayPhotos(), []);
  assert.equal(await uploadState(path), 'retired');
});

test('a photo of a day is of a day the calendar has, and never of a day after today', async () => {
  const path = await stored();
  // No work can be recorded after today, so no such day takes a photo.
  await rejectsWith(saveDay([], [path], { on: '9999-12-31' }), 'P0002');
  await db.as();
  const keep = (day) =>
    db.query('insert into public.garden_day_photos(garden_id, day, photo_path, photo_order) values ($1,$2,$3,1)', [
      garden,
      day,
      path,
    ]);
  await rejectsWith(keep('10000-01-01'), '23514');
  await rejectsWith(keep('0001-01-01 BC'), '23514');
  await user(owner);
});

test('who can open the garden sees and changes the photos of a day, and nobody else', async () => {
  await complete(await planned());
  const path = await stored();
  await saveDay([], [path]);
  await user(editor);
  assert.equal(await readable(path), true);
  const theirs = await stored();
  await saveDay([path], [theirs]);
  await user(outsider);
  assert.equal(await readable(theirs), false);
  assert.deepEqual(await dayPhotos(), []);
  await rejectsWith(saveDay([theirs], []), '42501');
  await user(owner);
  await rejectsWith(db.query('delete from public.garden_day_photos'), '42501');
});
