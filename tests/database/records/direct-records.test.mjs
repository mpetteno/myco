/*
 * Changes recorded straight into garden history, not through a scheduled
 * activity: a draft recorded on a chosen day, with its composters, and their
 * fill readings. The activities tests cover the same garden through planned work.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, editor, id, outsider, owner, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

let db;

const { one, user, save, record, createGarden, recordComposters } = activityCalls(() => db);

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('unscheduled draft recording rejects future dates in the supplied time zone', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const args = [garden, draft.id, draft.version, id(), id(), 'Recorded', '', null, 'Pacific/Auckland'];
  const recordOn = (offset) =>
    one(
      `select * from public.record_garden_draft(
    $1,$2,$3,$4,$5,(now() at time zone $9)::date + $10::int,$6,$7,$8,$9)`,
      [...args, offset],
    );
  await rejectsWith(recordOn(1), 'P4522');
  assert.equal(await one('select id from public.garden_records where id=$1', [args[3]]), undefined);
  const event = await recordOn(0);
  assert.equal(event.id, args[3]);
  assert.deepEqual(await recordOn(0), event);
});

test('a time zone further than 14 hours from UTC is invalid, so it cannot move today ahead', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const recordIn = (zone, offset) =>
    one(
      `select * from public.record_garden_draft(
      $1,$2,$3,$4,$5,(now() at time zone 'UTC')::date + $7::int,'Recorded','',null,$6)`,
      [garden, draft.id, draft.version, id(), id(), zone, offset],
    );
  // A POSIX offset of 160 hours, which PostgreSQL reads as a zone a week ahead.
  await rejectsWith(recordIn('XXX-160', 6), '22023');
  await rejectsWith(recordIn('XXX+160', 0), '22023');
  // The furthest real zones still work.
  assert.ok(await recordIn('Pacific/Kiritimati', 0));
  assert.ok(await recordIn('Etc/GMT+12', -1));
});

test('composter geometry is validated in a draft and recorded with it', async () => {
  const garden = await createGarden();
  const composter = {
    id: id(),
    name: 'Rear composter',
    shape: 'cylinder',
    radiusCm: 27.5,
    heightCm: 70,
    xCm: 250,
    yCm: 0,
  };
  const document = { ...base, composters: [composter] };
  for (const invalid of [
    { ...composter, xCm: 245 },
    { ...composter, xCm: -57 },
    { ...composter, radiusCm: 28 },
    { ...composter, heightCm: 0 },
    { ...composter, id: bed.id },
  ])
    await rejectsWith(save(garden, { ...base, composters: [invalid] }), '23514');
  await rejectsWith(save(garden, { ...base, composters: [composter, { ...composter, id: id() }] }), '23514');
  await rejectsWith(save(garden, { ...base, composters: [composter, { ...composter, xCm: 350 }] }), '23514');
  const outside = { ...composter, xCm: -55, yCm: -20 };
  assert.deepEqual((await save(garden, { ...base, composters: [outside] })).document.composters, [outside]);
  await rejectsWith(save(garden, { ...base, composters: [outside, { ...outside, id: id(), xCm: -60 }] }), '23514');

  const draft = await save(garden, document);
  assert.deepEqual(draft.document.composters, [composter]);
  assert.deepEqual((await record(draft, '2026-03-02')).scene.composters, [composter]);
});

test('bed work recorded from a draft leaves the composters where the garden has them', async () => {
  const garden = await createGarden();
  const bin = { id: id(), name: 'Rear bin', shape: 'cylinder', radiusCm: 25, heightCm: 70, xCm: 300, yCm: 0 };
  await recordComposters(garden, [bin]);
  const { day } = await one("select (now() at time zone 'UTC')::date::text as day");
  const recordBed = (draft, bedId) =>
    one("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,'Bed only','',$7,'UTC')", [
      garden,
      draft.id,
      draft.version,
      id(),
      id(),
      day,
      bedId,
    ]);
  const movedBed = { ...bed, yCm: 100 };
  const movedBin = { ...bin, xCm: 440, yCm: 400 };
  const herbs = { id: 'herbs', name: 'Herbs', xCm: 310, yCm: 0, widthCm: 100, lengthCm: 100 };
  const draft = await save(garden, { ...base, beds: [movedBed, herbs], composters: [movedBin] });
  const bedRecord = await recordBed(draft, bed.id);
  assert.deepEqual(bedRecord.scene.composters, [bin]);
  assert.deepEqual(bedRecord.scene.beds, [movedBed]);
  await rejectsWith(
    db.query("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
      garden,
      bedRecord.id,
      bedRecord.version,
      id(),
      day,
      'Bed only',
      '',
      { ...bedRecord.scene, composters: [] },
      'bed',
      bed.id,
    ]),
    '22023',
  );

  // The herbs go where the composter still is.
  await rejectsWith(recordBed(draft, 'herbs'), 'P4503');
  // The whole draft moves the composter too, so there the bed fits.
  const whole = await record(draft, day);
  assert.deepEqual(whole.scene.composters, [movedBin]);
  assert.deepEqual(whole.scene.beds, [movedBed, herbs]);
});

test('fill readings are independent, revision checked, idempotent and available to garden members', async () => {
  const garden = await createGarden();
  const otherGarden = await createGarden();
  const composter = { id: id(), name: 'Bin', shape: 'cube', sideCm: 90, xCm: 250, yCm: 0 };
  const draft = await save(garden, { ...base, composters: [composter] });
  const currentDay = new Date().toISOString().slice(0, 10);
  const pastDay = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const event = await recordComposters(garden, [composter]);
  const fill = (percent, expected = null, request = id(), gardenId = garden, layout = event, day = currentDay) =>
    one('select * from public.record_garden_composter_reading($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
      gardenId,
      composter.id,
      layout.id,
      layout.version,
      expected,
      request,
      percent,
      day,
      'UTC',
    ]);
  const readings = async () =>
    (
      await db.query(
        'select id,percent from public.garden_composter_readings where garden_id=$1 order by reading_order',
        [garden],
      )
    ).rows;
  const before = await one('select version from public.gardens where id=$1', [garden]);
  await rejectsWith(fill(10), '22023');
  await rejectsWith(fill(20, null, id(), garden, event, pastDay), '40001');
  await rejectsWith(fill(20, null, id(), otherGarden), '40001');
  const first = await fill(20);
  assert.equal(first.percent, 20);
  await rejectsWith(fill(40), '40001');
  await rejectsWith(fill(40, first.id, first.id), '22023');
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  await user(editor);
  try {
    assert.deepEqual(await readings(), [{ id: first.id, percent: 20 }]);
    let previous = first;
    for (const percent of [40, 60, 80, 100, 0]) previous = await fill(percent, previous.id);
    assert.equal(previous.percent, 0);
    await rejectsWith(
      db.query('update public.garden_composter_readings set percent=100 where id=$1', [first.id]),
      '42501',
    );
    await user(outsider);
    assert.deepEqual(await readings(), []);
    await rejectsWith(fill(80, previous.id), '42501');
  } finally {
    await user(owner);
  }
  assert.deepEqual(await fill(20, null, first.id), first);
  assert.deepEqual(
    (await readings()).map((row) => row.percent),
    [20, 40, 60, 80, 100, 0],
  );
  assert.deepEqual(await one('select version from public.gardens where id=$1', [garden]), before);
  assert.deepEqual(await one('select version,document from public.garden_drafts where id=$1', [draft.id]), {
    version: draft.version,
    document: draft.document,
  });
  assert.deepEqual(await one('select version,scene from public.garden_records where id=$1', [event.id]), {
    version: event.version,
    scene: event.scene,
  });
  const lastReading = (await readings()).at(-1);
  const moved = await recordComposters(garden, [{ ...composter, xCm: 300, sideCm: 105 }]);
  await rejectsWith(fill(20, lastReading.id), '40001');
  await fill(20, lastReading.id, id(), garden, moved);
  assert.equal((await readings()).length, 7);
});

test('a first fill reading of 0% is saved, and a reading must change the level', async () => {
  const composter = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const garden = await createGarden();
  const seen = await recordComposters(garden, [composter]);
  const read = (percent, expected = null) =>
    one(
      `select * from public.record_garden_composter_reading(p_garden_id => $1, p_composter_id => $2,
          p_seen_record_id => $3, p_seen_record_version => $4, p_expected_reading_id => $5, p_request_id => $6,
          p_percent => $7, p_day => (now() at time zone 'UTC')::date, p_time_zone => 'UTC')`,
      [garden, composter.id, seen.id, seen.version, expected, id(), percent],
    );
  const first = await read(0);
  assert.equal(first.percent, 0);
  await rejectsWith(read(0, first.id), '22023');
  assert.equal((await read(20, first.id)).percent, 20);
});

test('a fill reading for a composter missing from the record the user saw is refused as bad input', async () => {
  const composter = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const garden = await createGarden();
  const seen = await recordComposters(garden, [composter]);
  const removed = await recordComposters(garden, []);
  const read = (composter, record) =>
    one(
      `select * from public.record_garden_composter_reading(p_garden_id => $1, p_composter_id => $2,
            p_seen_record_id => $3, p_seen_record_version => $4, p_expected_reading_id => null, p_request_id => $5,
            p_percent => 20, p_day => (now() at time zone 'UTC')::date, p_time_zone => 'UTC')`,
      [garden, composter, record.id, record.version, id()],
    );
  await rejectsWith(read(composter.id, seen), '40001');
  await rejectsWith(read(composter.id, removed), '22023');
  await rejectsWith(read(id(), removed), '22023');
});
