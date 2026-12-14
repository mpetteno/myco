/*
 * Changes recorded straight into garden history, not through a scheduled
 * activity: a draft recorded on a chosen day, composters and their fill
 * readings. The activities tests cover the same garden through planned work.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../../support/database.mjs';
import {
  activityCalls,
  base,
  bed,
  editor,
  id,
  mulchDate,
  outsider,
  owner,
  plantingDate,
  today,
  users,
} from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

let db;

const { one, user, asService, save, record, createGarden, review } = activityCalls(() => db);

async function recordComposters(garden, date, composters) {
  const latest = await one(
    `select id,version from public.garden_records
    where garden_id=$1 and deleted_at is null and record_date<=$2 order by record_date desc,record_order desc limit 1`,
    [garden, date],
  );
  return one('select * from public.save_garden_composters($1,$2,$3,$4,$5,$6,$7)', [
    garden,
    latest?.id ?? null,
    latest?.version ?? null,
    id(),
    date,
    'Update composters',
    JSON.stringify(composters),
  ]);
}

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
  await assert.rejects(recordOn(1), { code: 'P4522' });
  assert.equal(await one('select id from public.garden_records where id=$1', [args[3]]), undefined);
  const event = await recordOn(0);
  assert.equal(event.id, args[3]);
  assert.deepEqual(await recordOn(0), event);
});

test('composter geometry is validated, recorded in Actual State, and preserved during bed work', async () => {
  const garden = await createGarden();
  const bin = { id: id(), name: 'Rear composter', shape: 'cylinder', radiusCm: 27.5, heightCm: 70, xCm: 250, yCm: 0 };
  const document = { ...base, composters: [bin] };
  for (const invalid of [
    { ...bin, xCm: 245 },
    { ...bin, xCm: -57 },
    { ...bin, radiusCm: 28 },
    { ...bin, heightCm: 0 },
    { ...bin, id: bed.id },
    { ...bin, areaPlan: {} },
  ])
    await assert.rejects(save(garden, { ...base, composters: [invalid] }), { code: '22023' });
  await assert.rejects(save(garden, { ...base, composters: [bin, { ...bin, id: id() }] }), { code: '22023' });
  await assert.rejects(save(garden, { ...base, composters: [bin, { ...bin, xCm: 350 }] }), { code: '22023' });
  const outside = { ...bin, xCm: -55, yCm: -20 };
  assert.deepEqual((await save(garden, { ...base, composters: [outside] })).document.composters, [outside]);
  await assert.rejects(save(garden, { ...base, composters: [outside, { ...outside, id: id(), xCm: -60 }] }), {
    code: '22023',
  });

  const draft = await save(garden, document);
  assert.deepEqual(draft.document.composters, [bin]);
  const info = await review(draft);
  assert.deepEqual(info.proposals, []);
  assert.deepEqual((await recordComposters(garden, plantingDate, [bin])).scene.composters, [bin]);

  const movedBed = { ...bed, yCm: 100 };
  const future = await save(
    garden,
    { ...base, beds: [movedBed], composters: [{ ...bin, xCm: 500 }] },
    draft.id,
    draft.version,
  );
  const bedRecord = await one('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
    garden,
    future.id,
    future.version,
    id(),
    id(),
    mulchDate,
    'Bed only',
    '',
    bed.id,
  ]);
  assert.deepEqual(bedRecord.scene.composters, [bin]);
  assert.deepEqual(bedRecord.scene.beds, [movedBed]);
  const altered = { ...bedRecord.scene, composters: [] };
  await assert.rejects(
    db.query('select * from public.save_garden_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
      garden,
      bedRecord.id,
      bedRecord.version,
      id(),
      mulchDate,
      'Bed only',
      '',
      altered,
      'bed',
      bed.id,
    ]),
    { code: '22023' },
  );
  assert.deepEqual((await record(future, today)).scene.composters, [bin]);
});

test('composter moves stay in layout history and out of subscribed activities', async () => {
  const garden = await createGarden();
  const bin = { id: id(), name: 'Rear bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const added = await recordComposters(garden, plantingDate, [bin]);
  assert.equal(added.layout_only, false);
  const movedBin = { ...bin, xCm: 300 };
  const args = [
    garden,
    added.id,
    added.version,
    id(),
    plantingDate,
    'Composter moved · Rear bin',
    JSON.stringify([movedBin]),
    '',
  ];
  const write = (args) => one('select * from public.save_garden_composters($1,$2,$3,$4,$5,$6,$7,$8)', args);
  const moved = await write(args);
  assert.equal(moved.layout_only, true);
  assert.deepEqual(moved.scene.composters, [movedBin]);
  assert.deepEqual(await write(args), moved);
  assert.deepEqual(await one('select layout_only from public.garden_record_summaries where id=$1', [moved.id]), {
    layout_only: true,
  });

  const notes = 'Side length · 50 cm → 60 cm';
  const edited = await write([
    garden,
    moved.id,
    moved.version,
    id(),
    plantingDate,
    'Composter edited · Rear bin',
    JSON.stringify([{ ...movedBin, sideCm: 60 }]),
    notes,
  ]);
  assert.equal(edited.layout_only, false);
  assert.equal(edited.notes, notes);
  assert.equal(edited.scene.composters[0].xCm, 300);
  const { subscription } = await one(
    "select public.manage_garden_calendar_subscription($1,'save',null,array['completed'],array['other']) as subscription",
    [garden],
  );
  await asService();
  try {
    const { feed } = await one('select public.read_garden_calendar_subscription($1) as feed', [subscription.id]);
    assert.ok(feed.events.some((event) => event.id === 'event-' + added.id));
    assert.ok(feed.events.some((event) => event.id === 'event-' + edited.id));
    assert.ok(feed.events.every((event) => event.id !== 'event-' + moved.id));
  } finally {
    await user(owner);
  }
});

test('fill readings are independent, revision checked, idempotent and available to garden members', async () => {
  const garden = await createGarden();
  const otherGarden = await createGarden();
  const bin = { id: id(), name: 'Bin', shape: 'cube', sideCm: 90, xCm: 250, yCm: 0 };
  const draft = await save(garden, { ...base, composters: [bin] });
  const currentDay = new Date().toISOString().slice(0, 10);
  const pastDay = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const event = await recordComposters(garden, currentDay, [bin]);
  const fill = (percent, expected = null, request = id(), gardenId = garden, layout = event, day = currentDay) =>
    one('select * from public.record_garden_composter_fill($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
      gardenId,
      bin.id,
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
  await assert.rejects(fill(10), { code: '22023' });
  await assert.rejects(fill(20, null, id(), garden, event, pastDay), { code: '40001' });
  await assert.rejects(fill(20, null, id(), otherGarden), { code: '40001' });
  const first = await fill(20);
  assert.equal(first.percent, 20);
  await assert.rejects(fill(40), { code: '40001' });
  await assert.rejects(fill(40, first.id, first.id), { code: '22023' });
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  await user(editor);
  try {
    assert.deepEqual(await readings(), [{ id: first.id, percent: 20 }]);
    let previous = first;
    for (const percent of [40, 60, 80, 100, 0]) previous = await fill(percent, previous.id);
    assert.equal(previous.percent, 0);
    await assert.rejects(db.query('update public.garden_composter_readings set percent=100 where id=$1', [first.id]), {
      code: '42501',
    });
    await user(outsider);
    assert.deepEqual(await readings(), []);
    await assert.rejects(fill(80, previous.id), { code: '42501' });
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
  const moved = await recordComposters(garden, currentDay, [{ ...bin, xCm: 300, sideCm: 105 }]);
  await assert.rejects(fill(20, lastReading.id), { code: '40001' });
  const afterMove = await fill(20, lastReading.id, id(), garden, moved);
  const removed = await recordComposters(garden, currentDay, []);
  await assert.rejects(fill(40, afterMove.id, id(), garden, removed), { code: '40001' });
  assert.equal((await readings()).length, 7);
});
