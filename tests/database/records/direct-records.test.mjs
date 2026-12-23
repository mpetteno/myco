/*
 * Changes recorded straight into garden history, not through a scheduled
 * activity: a draft recorded on a chosen day, composters and their fill
 * readings. The activities tests cover the same garden through planned work.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, editor, id, outsider, owner, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

let db;

const { one, user, asService, save, record, createGarden, review } = activityCalls(() => db);

// Composters are recorded today, on top of the latest record.
async function recordComposters(garden, composters) {
  const latest = await one(
    `select id,version from public.garden_records
    where garden_id=$1 and deleted_at is null order by record_date desc,record_order desc limit 1`,
    [garden],
  );
  return one("select * from public.save_garden_composters($1,$2,$3,$4,'UTC',$5,$6)", [
    garden,
    latest.id,
    latest.version,
    id(),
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

test('composter geometry is validated, recorded in Actual State, and preserved during bed work', async () => {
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
  const info = await review(draft);
  assert.deepEqual(info.proposals, []);
  assert.deepEqual((await recordComposters(garden, [composter])).scene.composters, [composter]);

  // Bed work after the composters were recorded today keeps them.
  const { day } = await one("select (now() at time zone 'UTC')::date::text as day");
  const movedBed = { ...bed, yCm: 100 };
  const future = await save(
    garden,
    { ...base, beds: [movedBed], composters: [{ ...composter, xCm: 500 }] },
    draft.id,
    draft.version,
  );
  const bedRecord = await one("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
    garden,
    future.id,
    future.version,
    id(),
    id(),
    day,
    'Bed only',
    '',
    bed.id,
  ]);
  assert.deepEqual(bedRecord.scene.composters, [composter]);
  assert.deepEqual(bedRecord.scene.beds, [movedBed]);
  const altered = { ...bedRecord.scene, composters: [] };
  await rejectsWith(
    db.query("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
      garden,
      bedRecord.id,
      bedRecord.version,
      id(),
      day,
      'Bed only',
      '',
      altered,
      'bed',
      bed.id,
    ]),
    '22023',
  );
  assert.deepEqual((await record(future, day)).scene.composters, [composter]);
});

// The names a refused layout carries in its detail, so the app can say what is in the way.
const inTheWay = (error) => {
  assert.equal(error.code, 'P4511');
  return JSON.parse(error.detail);
};

test('a layout refused for a recorded composter names it and the bed', async () => {
  const garden = await createGarden();
  await record(await save(garden, base), '2026-01-10');
  const rearBin = { id: id(), name: 'Rear bin', shape: 'cylinder', radiusCm: 25, heightCm: 70, xCm: 300, yCm: 0 };
  await recordComposters(garden, [rearBin]);
  const herbs = { id: 'herbs', name: 'Herbs', xCm: 310, yCm: 0, widthCm: 100, lengthCm: 100 };
  const draft = await save(garden, { ...base, beds: [bed, herbs] });
  await assert.rejects(
    one(
      "select * from public.record_garden_draft($1,$2,$3,$4,$5,(now() at time zone 'UTC')::date,'Layout','',null,'UTC')",
      [garden, draft.id, draft.version, id(), id()],
    ),
    (error) => {
      assert.deepEqual(inTheWay(error), { bed: 'Herbs', composter: 'Rear bin' });
      return true;
    },
  );
  const change = { facet: 'bed', bed: 'herbs', area: null, before: null, after: herbs };
  const latest = await one(
    'select scene from public.garden_records where garden_id=$1 order by record_order desc limit 1',
    [garden],
  );
  await db.as();
  await assert.rejects(
    one('select private.apply_changes($1,$2)', [JSON.stringify(latest.scene), JSON.stringify([change])]),
    (error) => {
      assert.deepEqual(inTheWay(error), { bed: 'Herbs', composter: 'Rear bin' });
      return true;
    },
  );
  await user(owner);
});

test('composter moves stay in layout history and out of subscribed activities', async () => {
  const garden = await createGarden();
  const composter = { id: id(), name: 'Rear bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const added = await recordComposters(garden, [composter]);
  assert.equal(added.layout_only, false);
  const movedBin = { ...composter, xCm: 300 };
  const args = [
    garden,
    added.id,
    added.version,
    id(),
    'UTC',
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
    'UTC',
    'Composter edited · Rear bin',
    JSON.stringify([{ ...movedBin, sideCm: 60 }]),
    notes,
  ]);
  assert.equal(edited.layout_only, false);
  assert.equal(edited.notes, notes);
  assert.equal(edited.scene.composters[0].xCm, 300);
  const { subscription } = await one(
    "select public.save_garden_calendar_subscription($1,null,array['completed'],array['composter']) as subscription",
    [garden],
  );
  await asService();
  try {
    const { feed } = await one('select public.read_garden_calendar_feed($1) as feed', [subscription.feedId]);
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

// The latest record of a garden, as a caller who loaded it would have seen it.
const latestRecord = (garden) =>
  one(
    `select id,version from public.garden_records
    where garden_id=$1 and deleted_at is null order by record_date desc,record_order desc limit 1`,
    [garden],
  );

test('composters are saved today in the sent time zone, on top of the record the caller saw', async () => {
  const garden = await createGarden();
  const composter = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const seen = await latestRecord(garden);
  const write = (gardenId, seenId, seenVersion, zone = 'Pacific/Kiritimati', request = id()) =>
    one(
      `select * from public.save_garden_composters(p_garden_id => $1, p_seen_record_id => $2,
          p_seen_record_version => $3, p_record_id => $4, p_time_zone => $5, p_title => 'Composter added',
          p_composters => $6)`,
      [gardenId, seenId, seenVersion, request, zone, JSON.stringify([composter])],
    );
  await rejectsWith(write(garden, seen.id, seen.version, null), '22023');
  await rejectsWith(write(garden, seen.id, seen.version + 1), '40001');
  await rejectsWith(write(garden, null, 1), '40001');
  const request = id();
  const saved = await write(garden, seen.id, seen.version, 'Pacific/Kiritimati', request);
  assert.deepEqual(
    await one(
      `select record_date = (now() at time zone 'Pacific/Kiritimati')::date as today
        from public.garden_records where id=$1`,
      [saved.id],
    ),
    { today: true },
  );
  assert.deepEqual(await write(garden, seen.id, seen.version, 'Pacific/Kiritimati', request), saved);
  await rejectsWith(write(garden, seen.id, seen.version), '40001');

  // A garden with no record yet is seen at its own version, as the planner sees it.
  const empty = await one(
    'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id,version',
    [owner, 'Empty', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
  );
  await rejectsWith(write(empty.id, null, null), '40001');
  await rejectsWith(write(empty.id, null, empty.version + 1), '40001');
  assert.deepEqual((await write(empty.id, null, empty.version)).scene.composters, [composter]);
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

test('what happened to a composter is saved with its record, and nothing else counts as one change', async () => {
  const garden = await createGarden();
  const composter = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const { id: _id, xCm: _x, yCm: _y, ...details } = composter;
  const changeOf = async (composters) => (await recordComposters(garden, composters)).composter_change;
  assert.deepEqual(await changeOf([composter]), { kind: 'added', composter: details });
  assert.deepEqual(await changeOf([{ ...composter, xCm: 300 }]), { kind: 'moved', composter: details });
  const larger = { ...composter, xCm: 300, sideCm: 60 };
  assert.deepEqual(await changeOf([larger]), {
    kind: 'edited',
    composter: { ...details, sideCm: 60 },
    previous: details,
  });
  const second = { ...composter, id: id(), name: 'Second', xCm: 400 };
  await rejectsWith(recordComposters(garden, [larger]), '22023');
  await rejectsWith(recordComposters(garden, [{ ...larger, sideCm: 70 }, second]), '22023');
  await changeOf([larger, second]);
  const removed = await recordComposters(garden, [second]);
  assert.deepEqual(removed.composter_change, { kind: 'removed', composter: { ...details, sideCm: 60 } });
  assert.deepEqual(await one('select composter_change from public.garden_record_summaries where id=$1', [removed.id]), {
    composter_change: removed.composter_change,
  });
  assert.equal((await save(garden, base)).composter_change, undefined);
});

test('a correction says whether the words of a composter record were changed', async () => {
  const garden = await createGarden();
  const composter = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const recorded = await recordComposters(garden, [composter]);
  const correct = (version, title, notes) =>
    one("select * from public.save_garden_record($1,$2,$3,$4,$5::date,'UTC',$6,$7,$8,'layout',null)", [
      garden,
      recorded.id,
      version,
      id(),
      '2026-01-02',
      title,
      notes,
      JSON.stringify(recorded.scene),
    ]);
  const dated = await correct(1, recorded.title, recorded.notes);
  assert.deepEqual(dated.composter_change, recorded.composter_change);
  const reworded = await correct(2, recorded.title, 'The big one');
  assert.deepEqual(reworded.composter_change, { ...recorded.composter_change, reworded: true });
  const again = await correct(3, recorded.title, 'The big one');
  assert.equal(again.composter_change.reworded, true, 'it stays');
});

test(
  'a correction of the composter itself changes what its record says happened',
  { todo: 'red: the record keeps what it said before the correction' },
  async () => {
    const garden = await createGarden();
    const composter = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
    const other = { ...composter, id: id(), name: 'Second', xCm: 400 };
    const { id: _id, xCm: _x, yCm: _y, ...details } = composter;
    const recorded = await recordComposters(garden, [composter]);
    let version = recorded.version;
    const correct = async (composters, { title = recorded.title, notes = recorded.notes, byApp = true } = {}) => {
      const corrected = await one(
        `select * from public.save_garden_record(p_garden_id => $1, p_record_id => $2, p_record_version => $3,
          p_request_id => $4, p_record_date => $5::date, p_time_zone => 'UTC', p_title => $6, p_notes => $7,
          p_document => $8, p_kind => 'layout', p_bed_id => null, p_words_by_app => $9)`,
        [
          garden,
          recorded.id,
          version,
          id(),
          recorded.record_date,
          title,
          notes,
          JSON.stringify({ ...recorded.scene, composters }),
          byApp,
        ],
      );
      ({ version } = corrected);
      return corrected;
    };
    const larger = await correct([{ ...composter, sideCm: 60 }], { notes: 'Side length: 60 cm' });
    assert.deepEqual(larger.composter_change, { kind: 'added', composter: { ...details, sideCm: 60 } });
    assert.equal(larger.notes, 'Side length: 60 cm', 'the words for the calendar feed are the new ones');

    const gone = await correct([], { title: 'Garden layout', notes: '' });
    assert.deepEqual(gone.composter_change, { kind: 'layout' });
    assert.equal(gone.layout_only, true, 'nothing happened: the activities leave it out');

    const both = await correct([composter, other]);
    assert.deepEqual(both.composter_change, { kind: 'layout' });
    assert.equal(both.layout_only, false);

    const again = await correct([composter]);
    assert.deepEqual(again.composter_change, { kind: 'added', composter: details });

    const reworded = await correct([{ ...composter, sideCm: 70 }], { notes: 'The big one', byApp: false });
    assert.deepEqual(reworded.composter_change, { kind: 'added', composter: details, reworded: true });
    const kept = await correct([], { notes: 'The big one' });
    assert.equal(kept.composter_change.reworded, true, 'words of a person stay');
  },
);

test(
  'a composter moved by its record and made larger by a correction is an activity',
  { todo: 'red: the record stays one of the layout only' },
  async () => {
    const garden = await createGarden();
    const composter = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
    const { id: _id, xCm: _x, yCm: _y, ...details } = composter;
    await recordComposters(garden, [composter]);
    const moved = await recordComposters(garden, [{ ...composter, xCm: 300 }]);
    assert.equal(moved.layout_only, true);
    const corrected = await one(
      "select * from public.save_garden_record($1,$2,1,$3,$4::date,'UTC',$5,$6,$7,'layout',null)",
      [
        garden,
        moved.id,
        id(),
        moved.record_date,
        moved.title,
        moved.notes,
        JSON.stringify({ ...moved.scene, composters: [{ ...composter, xCm: 300, sideCm: 60 }] }),
      ],
    );
    assert.deepEqual(corrected.composter_change, {
      kind: 'edited',
      composter: { ...details, sideCm: 60 },
      previous: details,
    });
    assert.equal(corrected.layout_only, false);
  },
);
