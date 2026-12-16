/*
 * One retry rule for every write that takes a request id: the same id from the
 * same member with the same content returns the first result; the same id with
 * other content, or from another member, is refused with 22023. Only a row
 * someone changed since answers 40001.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, editor, id, owner, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

let db;

const { one, user, save, createGarden, review } = activityCalls(() => db);

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

async function sharedGarden() {
  const garden = await createGarden();
  await one('select public.share_garden($1,$2)', [garden, users[editor]]);
  return garden;
}

// Runs a call as the editor, then goes back to the owner.
async function asEditor(call) {
  await user(editor);
  try {
    return await call();
  } finally {
    await user(owner);
  }
}

test('a draft save repeated by another member is refused, not taken for a stale save', async () => {
  const garden = await sharedGarden();
  const draftId = id();
  const request = id();
  const write = () =>
    one('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)', [garden, draftId, request, 'Plan', base]);
  const first = await write();
  assert.deepEqual(await write(), first);
  await rejectsWith(asEditor(write), '22023');
});

test('a record write repeated with other content or by another member is refused', async () => {
  const garden = await sharedGarden();
  const draft = await save(garden, { ...base, beds: [{ ...bed, yCm: 100 }] });
  const recordId = id();
  const request = id();
  const recordAs = (title) =>
    one("select * from public.record_garden_draft($1,$2,$3,$4,$5,'2026-03-05',$6,'',null,'UTC')", [
      garden,
      draft.id,
      draft.version,
      recordId,
      request,
      title,
    ]);
  const recorded = await recordAs('Moved');
  assert.equal(recorded.last_request_actor, owner);
  assert.deepEqual(await recordAs('Moved'), recorded);
  await rejectsWith(recordAs('Renamed'), '22023');
  await rejectsWith(
    asEditor(() => recordAs('Moved')),
    '22023',
  );

  const correction = id();
  const correct = () =>
    one("select * from public.save_garden_record($1,$2,$3,$4,'2026-03-05','UTC','Corrected','',$5,'layout',null)", [
      garden,
      recordId,
      recorded.version,
      correction,
      recorded.scene,
    ]);
  const corrected = await correct();
  assert.deepEqual(await correct(), corrected);
  await rejectsWith(asEditor(correct), '22023');
  // The record changed after the first request: a late retry of it is a conflict.
  await rejectsWith(recordAs('Moved'), '40001');

  const deletion = id();
  const remove = (version) =>
    db.query('select public.delete_garden_record($1,$2,$3,$4)', [garden, recordId, version, deletion]);
  await remove(corrected.version);
  await remove(corrected.version);
  await rejectsWith(remove(corrected.version + 1), '22023');
  await rejectsWith(
    asEditor(() => remove(corrected.version)),
    '22023',
  );
});

test('composters and fill readings repeated with other content or by another member are refused', async () => {
  const garden = await sharedGarden();
  const seen = await one('select id,version from public.garden_records where garden_id=$1', [garden]);
  const bin = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const recordId = id();
  const saveBins = (bins) =>
    one("select * from public.save_garden_composters($1,$2,$3,$4,'UTC','Composters',$5)", [
      garden,
      seen.id,
      seen.version,
      recordId,
      JSON.stringify(bins),
    ]);
  const withBin = await saveBins([bin]);
  assert.deepEqual(await saveBins([bin]), withBin);
  await rejectsWith(saveBins([{ ...bin, xCm: 300 }]), '22023');
  await rejectsWith(
    asEditor(() => saveBins([bin])),
    '22023',
  );

  const request = id();
  const read = (percent, expected = null) =>
    one(
      `select * from public.record_garden_composter_reading($1,$2,$3,$4,$5,$6,$7,
          (now() at time zone 'UTC')::date,'UTC')`,
      [garden, bin.id, withBin.id, withBin.version, expected, request, percent],
    );
  const reading = await read(40);
  assert.deepEqual(await read(40), reading);
  await rejectsWith(read(40, reading.id), '22023');
  await rejectsWith(
    asEditor(() => read(40)),
    '22023',
  );
});

test('another member repeating the request id of planned work is refused', async () => {
  const garden = await sharedGarden();
  const draft = await save(garden, base);
  const info = await review(draft);
  const row = { activityType: 'care', plannedDate: '2026-03-20', title: 'Water', bedId: bed.id };
  const [task] = (
    await db.query("select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)", [
      garden,
      draft.id,
      draft.version,
      info.baseId,
      info.baseVersion,
      id(),
      JSON.stringify([row]),
    ])
  ).rows;
  const request = id();
  const revise = () =>
    one("select * from public.revise_garden_activity($1,$2,$3,$4,'2026-03-21','Water','','','[]',false)", [
      garden,
      task.id,
      task.version,
      request,
    ]);
  const revised = await revise();
  assert.deepEqual(await revise(), revised);
  await rejectsWith(asEditor(revise), '22023');

  const done = id();
  const complete = () =>
    one(
      "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,'2026-03-21','UTC','',true,null)->'activity')).*",
      [garden, task.id, revised.version, done],
    );
  const completed = await complete();
  assert.deepEqual(await complete(), completed);
  await rejectsWith(asEditor(complete), '22023');
});

test(
  'a record or reading id used in another garden is not yours',
  { todo: 'red: records and readings are looked up by their id alone (Stage 4 review)' },
  async () => {
    const [first, second] = [await createGarden(), await createGarden()];
    const seen = async (garden) =>
      one('select id,version from public.garden_records where garden_id=$1 order by record_order desc limit 1', [
        garden,
      ]);
    const bin = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
    const saveBins = async (garden, recordId) => {
      const latest = await seen(garden);
      return one("select * from public.save_garden_composters($1,$2,$3,$4,'UTC','Composters',$5)", [
        garden,
        latest.id,
        latest.version,
        recordId,
        JSON.stringify([bin]),
      ]);
    };
    const read = async (garden, request) => {
      const latest = await seen(garden);
      return one(
        `select * from public.record_garden_composter_reading($1,$2,$3,$4,null,$5,40,
            (now() at time zone 'UTC')::date,'UTC')`,
        [garden, bin.id, latest.id, latest.version, request],
      );
    };
    const recorded = await saveBins(first, id());
    await saveBins(second, id());
    const reading = await read(first, id());

    await rejectsWith(saveBins(second, recorded.id), '42501');
    await rejectsWith(read(second, reading.id), '42501');
    const latest = await seen(second);
    await rejectsWith(
      one(
        "select * from public.record_garden_plant_outcome($1,$2,$3,$4,current_date,'UTC',$5,'area',$6,'picked','Picked','')",
        [
          second,
          latest.id,
          latest.version,
          recorded.id,
          bed.id,
          JSON.stringify([{ cropKey: 'crop-a', positions: ['0:0:0'] }]),
        ],
      ),
      '42501',
    );
  },
);
