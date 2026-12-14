import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { actAs, createDatabase } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db;
const owner = '11111111-1111-4111-8111-111111111111';
const editor = '22222222-2222-4222-8222-222222222222';
const outsider = '33333333-3333-4333-8333-333333333333';
const id = () => crypto.randomUUID();
const baselineDate = '2026-03-01';
const plantingDate = '2026-03-03';
const mulchDate = '2026-03-05';
const today = '2026-03-10';
const bed = { id: 'raised', name: 'Raised bed', xCm: 0, yCm: 0, widthCm: 250, lengthCm: 150 };
const base = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed] };
const layers = [{ id: 'straw-layer', material: { id: 'straw', name: 'Straw', version: 1, notes: '' } }];

const cropArea = {
  ...patternArea('single'),
  id: 'tomatoes',
  xCm: 0,
  yCm: 0,
  widthCm: 100,
  lengthCm: 100,
  mulch: layers,
};

const neighbour = { ...cropArea, id: 'neighbour', xCm: 125, mulch: [] };
const layout = (areas, extra) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }], ...extra });
const one = async (sql, args) => (await db.query(sql, args)).rows[0];
const user = (userId) => actAs(db, userId);
const asService = () => actAs(db, null, 'service_role');
const asAdmin = () => actAs(db, null);

const save = (garden, document, draftId = id(), version = null) =>
  one('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [garden, draftId, version, id(), 'Plan', document]);

const record = (draft, date) =>
  one('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
    draft.garden_id,
    draft.id,
    draft.version,
    id(),
    id(),
    date,
    'Recorded',
    '',
    null,
  ]);

async function createGarden(document = base) {
  const { id: garden } = await one(
    'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
    [owner, 'Garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
  );
  await record(await save(garden, document), baselineDate);
  return garden;
}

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

const review = async (draft) =>
  (
    await one('select public.review_garden_draft($1,$2,$3,$4) as info', [
      draft.garden_id,
      draft.id,
      draft.version,
      today,
    ])
  ).info;

const schedule = async (draft, info, rows, request = id()) =>
  (
    await db.query('select * from public.schedule_garden_activities($1,$2,$3,$4,$5,$6,$7,$8)', [
      draft.garden_id,
      draft.id,
      draft.version,
      today,
      info.baseId,
      info.baseVersion,
      request,
      rows,
    ])
  ).rows;

const work = (activityType, plannedDate = plantingDate, scope = {}) => ({
  activityType,
  plannedDate,
  title: activityType,
  bedId: bed.id,
  ...scope,
});

const areaScope = { areaId: cropArea.id };

const done = (task, date, request = id()) =>
  one('select * from public.complete_garden_activity($1,$2,$3,$4,$5,$6,true)', [
    task.garden_id,
    task.id,
    task.version,
    request,
    date,
    'Finished',
  ]);

const scene = async (task) =>
  (await one('select scene from public.garden_records where id=$1', [task.completion_record_id])).scene;

const completeSeedbed = (task, date, actual, request = id()) =>
  one('select * from public.complete_garden_activity($1,$2,$3,$4,$5,$6,true,$7)', [
    task.garden_id,
    task.id,
    task.version,
    request,
    date,
    '',
    [{ actual, lost: 0, discarded: 0 }],
  ]);

const recordActivity = (draft, info, row, date, { actual = null, request = id(), notes = '', confirmed = true } = {}) =>
  one('select * from public.record_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [
    draft.garden_id,
    draft.id,
    draft.version,
    today,
    info.baseId,
    info.baseVersion,
    request,
    row,
    date,
    notes,
    confirmed,
    actual,
  ]);

const revise = (
  task,
  {
    date = task.planned_date,
    title = task.title,
    notes = '',
    recap = '',
    items = [],
    cancel = false,
    request = id(),
  } = {},
) =>
  one('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
    task.garden_id,
    task.id,
    task.version,
    request,
    date,
    title,
    notes,
    recap,
    JSON.stringify(items),
    cancel,
  ]);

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

before(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'outsider@example.test' },
  });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('closing a draft requires completed work and preserves the draft and activity records', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const setClosed = (current, closed) =>
    one('select * from public.set_garden_draft_closed($1,$2,$3,$4)', [garden, current.id, current.updated_at, closed]);
  await assert.rejects(setClosed(draft, true), { code: 'P4523' });
  const [first, second, cancelled] = await schedule(draft, await review(draft), [
    work('care'),
    work('harvest'),
    work('other'),
  ]);
  const completed = await done(first, plantingDate);
  await revise(cancelled, { date: plantingDate, cancel: true });
  await assert.rejects(setClosed(draft, true), { code: 'P4523' });
  await done(second, plantingDate);

  await user(outsider);
  try {
    await assert.rejects(setClosed(draft, true), { code: '42501' });
  } finally {
    await user(owner);
  }

  const closed = await setClosed(draft, true);
  assert.ok(closed.closed_at);
  assert.equal(closed.version, draft.version);
  assert.deepEqual(closed.document, draft.document);
  assert.deepEqual(await setClosed(draft, true), closed);
  assert.deepEqual(await one('select * from public.garden_activities where id=$1', [first.id]), completed);
  await assert.rejects(review(draft), { code: 'P4524' });
  await assert.rejects(save(garden, base, draft.id, draft.version), { code: 'P4524' });

  const reopened = await setClosed(closed, false);
  assert.equal(reopened.closed_at, null);
  assert.equal(reopened.version, draft.version);
  await assert.rejects(setClosed(draft, true), { code: '40001' });
  await review(reopened);
  assert.equal(Number((await save(garden, base, reopened.id, reopened.version)).version), Number(draft.version) + 1);
});

test('mulch estimate settings are validated and respect catalogue permissions', async () => {
  await asAdmin();
  await db.query("update public.mulch_types set estimate_mode='bulk', default_depth_cm=5 where name='paglia'");
  await db.query("update public.mulch_types set estimate_mode='sheet' where name='cartone'");
  await user(owner);
  assert.equal(
    (await db.query("update public.mulch_types set default_depth_cm=7 where name='paglia'")).affectedRows,
    0,
  );
  await asAdmin();
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [owner]);
  await user(owner);
  try {
    await assert.rejects(db.query("update public.mulch_types set default_depth_cm=5 where name='cartone'"), {
      code: '23514',
    });
    const updated = await one(
      "update public.mulch_types set default_depth_cm=7 where name='paglia' returning default_depth_cm",
    );
    assert.equal(Number(updated.default_depth_cm), 7);
  } finally {
    await asAdmin();
    await db.query('delete from public.catalogue_administrators where user_id=$1', [owner]);
    await user(owner);
  }

  const garden = await createGarden();
  const [layer] = layers;
  const bulk = { ...layer.material, estimateMode: 'bulk', defaultDepthCm: 5 };
  const sheet = { ...layer.material, estimateMode: 'sheet' };
  const configured = [
    { ...layer, material: bulk, depthCm: 2.5, weightPerUnit: 61 },
    { id: 'cardboard', material: sheet, weightPerUnit: 0.5 },
  ];
  const document = layout([{ ...cropArea, mulch: configured }]);
  const draft = await save(garden, document);
  assert.deepEqual(draft.document.beds[0].areaPlan.areas[0].mulch, configured);
  assert.deepEqual((await record(draft, mulchDate)).scene.beds[0].areaPlan.areas[0].mulch, configured);

  for (const bad of [
    { ...layer, depthCm: '2' },
    { ...layer, depthCm: 0 },
    { ...layer, depthCm: -1 },
    { ...layer, depthCm: null },
    { ...layer, material: sheet, depthCm: 2 },
    { ...layer, material: { ...sheet, defaultDepthCm: 5 } },
    { ...layer, material: { ...bulk, defaultDepthCm: '5' } },
    { ...layer, material: { ...bulk, estimateMode: 'other' } },
    { ...layer, material: { ...bulk, categoryCode: 'living' } },
  ]) {
    await assert.rejects(save(garden, layout([{ ...cropArea, mulch: [bad] }])), { code: '22023' });
  }
  // A material with no estimate mode is measured as bulk, whatever it is called.
  const unset = [{ ...layer, material: { ...layer.material, name: 'cartone' }, depthCm: 2 }];
  assert.deepEqual(
    (await save(garden, layout([{ ...cropArea, mulch: unset }]))).document.beds[0].areaPlan.areas[0].mulch,
    unset,
  );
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

test('one draft produces independent area activities and each completion applies only its work', async () => {
  const garden = await createGarden(layout([neighbour]));
  const draft = await save(garden, layout([neighbour, cropArea]));
  const info = await review(draft);
  assert.deepEqual(
    info.proposals.map((row) => [row.type, row.bedId, row.areaId]),
    [
      ['layout', bed.id, cropArea.id],
      ['planting', bed.id, cropArea.id],
      ['mulch', bed.id, cropArea.id],
    ],
  );
  const rows = [
    work('layout', '2026-03-02', areaScope),
    work('planting', plantingDate, areaScope),
    work('mulch', mulchDate, areaScope),
    work('care', mulchDate, areaScope),
  ];
  const request = id();
  const [prepare, plant, mulch, care] = await schedule(draft, info, rows, request);
  assert.equal(plant.area_number, 2);
  assert.equal(plant.area_id, cropArea.id);
  assert.deepEqual(
    (await schedule(draft, info, rows, request)).map((task) => task.id),
    [prepare.id, plant.id, mulch.id, care.id],
  );
  await assert.rejects(schedule(draft, info, [work('other')], request), { code: '22023' });
  await assert.rejects(db.query('select 1 from public.garden_activity_receipts'), { code: '42501' });
  assert.equal(
    Number((await one('select count(*) from public.garden_activities where garden_id=$1', [garden])).count),
    4,
  );
  await assert.rejects(schedule(draft, info, rows), { code: 'P4513' });
  assert.equal((await review(draft)).related.length, 4);
  await assert.rejects(done(plant, plantingDate), { code: 'P4510' });
  const corrected = await save(garden, layout([neighbour]), draft.id, draft.version);
  await assert.rejects(schedule(draft, info, [work('other')]), { code: '40001' });
  await db.query('select public.delete_garden_draft($1,$2,$3)', [garden, draft.id, corrected.version]);
  const area = (document, areaId) => document.beds[0].areaPlan.areas.find((area) => area.id === areaId);
  const prepared = await scene(await done(prepare, '2026-03-02'));
  assert.equal(area(prepared, cropArea.id).kind, 'unplanted');
  assert.deepEqual(area(prepared, cropArea.id).mulch, []);
  assert.ok((await save(garden, prepared)).document.beds[0].areaPlan.areas.some((area) => area.prepared));
  const plantRequest = id();
  const plantedTask = await done(plant, plantingDate, plantRequest);
  assert.deepEqual(await done(plant, plantingDate, plantRequest), plantedTask);
  await assert.rejects(done(plant, mulchDate, plantRequest), { code: '22023' });
  await assert.rejects(done(plant, plantingDate), { code: '40001' });
  await assert.rejects(done({ ...plant, id: id() }, plantingDate), { code: 'P0002' });
  await assert.rejects(
    one('select * from public.complete_garden_activity($1,$2,$3,$4,$5,$6,false)', [
      garden,
      mulch.id,
      mulch.version,
      id(),
      mulchDate,
      '',
    ]),
    { code: '22023' },
  );
  assert.equal(
    Number(
      (
        await one('select count(*) from public.garden_records where garden_id=$1 and planned_date=$2', [
          garden,
          plantingDate,
        ])
      ).count,
    ),
    1,
  );
  const planted = await scene(plantedTask);
  assert.deepEqual(area(planted, cropArea.id).pattern, cropArea.pattern);
  assert.deepEqual(area(planted, cropArea.id).mulch, []);
  const mulched = await scene(await done(mulch, mulchDate));
  assert.deepEqual(area(mulched, cropArea.id).mulch, layers);
  assert.deepEqual(area(mulched, neighbour.id), neighbour);
  const logged = await done(care, plantingDate);
  assert.equal(logged.status, 'completed');
  assert.equal(logged.completion_record_id, null);
  const { subscription } = await one(
    "select public.manage_garden_calendar_subscription($1,'save',null,array['completed'],array['care','other']) as subscription",
    [garden],
  );
  await asService();
  try {
    const { feed } = await one('select public.read_garden_calendar_subscription($1) as feed', [subscription.id]);
    assert.ok(feed.events.some((event) => event.id.startsWith('event-') && event.title === 'Recorded'));
    assert.ok(feed.events.some((event) => event.id === 'task-' + logged.id && event.day === plantingDate));
  } finally {
    await user(owner);
  }
});

test('recording one draft activity atomically applies only its change and retries return the same task', async () => {
  const garden = await createGarden(layout([neighbour]));
  const draft = await save(garden, layout([neighbour, cropArea]));
  const initial = await review(draft);
  const planting = work('planting', '', areaScope);
  await assert.rejects(recordActivity(draft, initial, planting, plantingDate), { code: 'P4510' });
  assert.deepEqual((await review(draft)).related, []);
  await assert.rejects(
    recordActivity(draft, initial, work('layout', '', areaScope), plantingDate, { confirmed: false }),
    { code: '22023' },
  );
  await assert.rejects(recordActivity(draft, initial, work('layout', '', areaScope), '9999-12-31'), { code: 'P4522' });
  await user(outsider);
  try {
    await assert.rejects(recordActivity(draft, initial, work('layout', '', areaScope), plantingDate), {
      code: '42501',
    });
  } finally {
    await user(owner);
  }

  const prepared = await recordActivity(draft, initial, work('layout', '', areaScope), '2026-03-02');
  assert.equal(prepared.status, 'completed');
  assert.equal(
    (await scene(prepared)).beds[0].areaPlan.areas.find((area) => area.id === cropArea.id).kind,
    'unplanted',
  );
  await assert.rejects(recordActivity(draft, initial, planting, plantingDate), { code: '40001' });

  const next = await review(draft);
  const request = id();
  const planted = await recordActivity(draft, next, planting, plantingDate, { request, notes: 'Watered' });
  const areas = (await scene(planted)).beds[0].areaPlan.areas;
  assert.deepEqual(areas.find((area) => area.id === cropArea.id).pattern, cropArea.pattern);
  assert.deepEqual(areas.find((area) => area.id === cropArea.id).mulch, []);
  assert.deepEqual(await recordActivity(draft, next, planting, plantingDate, { request, notes: 'Watered' }), planted);
  await assert.rejects(recordActivity(draft, next, planting, plantingDate, { request, notes: 'Different notes' }), {
    code: '22023',
  });
  assert.deepEqual((await review(draft)).related.map((row) => [row.type, row.status]).sort(), [
    ['layout', 'completed'],
    ['planting', 'completed'],
  ]);
  const [mulch] = await schedule(draft, await review(draft), [work('mulch', mulchDate, areaScope)]);
  assert.equal(mulch.status, 'planned');
});

test('direct seedbed recording rolls back missing stock and invalid quantities before advancing the ledger', async () => {
  const cleared = { ...cropArea, kind: 'unplanted', prepared: true, pattern: undefined, mulch: [] };
  const garden = await createGarden(layout([cleared, neighbour]));
  const plant = cropArea.pattern.plant;
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }],
        manual: [],
      },
    }),
  );
  const seedbedPlan = [
    {
      plant,
      planned: 4,
      buffer: 0,
      sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 }],
    },
  ];
  const sowing = work('seedbed_sowing', '', { bedId: '', seedbedPlan });
  const transplant = work('transplant', '', { ...areaScope, seedbedPlan });
  const initial = await review(draft);
  const quantities = (actual) => [{ actual, lost: 0, discarded: 0 }];
  await assert.rejects(recordActivity(draft, initial, sowing, '2026-03-02', { actual: quantities(0) }), {
    code: 'P4502',
  });
  await assert.rejects(recordActivity(draft, initial, transplant, plantingDate, { actual: quantities(4) }), {
    code: 'P4501',
  });
  assert.deepEqual((await review(draft)).related, []);
  assert.equal(await one('select id from public.garden_seedbed_events where garden_id=$1', [garden]), undefined);
  const sown = await recordActivity(draft, initial, sowing, '2026-03-02', { actual: quantities(4) });
  assert.equal(sown.completion_record_id, null);
  const next = await review(draft);
  const request = id();
  const moved = await recordActivity(draft, next, transplant, plantingDate, { actual: quantities(3), request });
  assert.equal((await scene(moved)).beds[0].areaPlan.areas[0].kind, 'rows');
  assert.deepEqual(
    await recordActivity(draft, next, transplant, plantingDate, { actual: quantities(3), request }),
    moved,
  );
  const ledger = await db.query(
    'select changes from public.garden_seedbed_events where garden_id=$1 order by event_date',
    [garden],
  );
  assert.deepEqual(
    ledger.rows.map(({ changes: [change] }) => [change.sown, change.transplanted]),
    [
      [4, 0],
      [0, 3],
    ],
  );
});

test('layout swaps are grouped, batches are atomic, and late completion protects later snapshots', async () => {
  const original = layout([cropArea, neighbour]);
  const garden = await createGarden(original);
  const draft = await save(
    garden,
    layout([
      { ...cropArea, xCm: 125 },
      { ...neighbour, xCm: 0 },
    ]),
  );
  const info = await review(draft);
  assert.deepEqual(
    info.proposals.map((row) => [row.type, row.bedId, row.areaId]),
    [['layout', bed.id, undefined]],
  );
  await assert.rejects(schedule(draft, info, [work('care'), work('layout', plantingDate, areaScope)]), {
    code: 'P4511',
  });
  assert.equal(
    Number((await one('select count(*) from public.garden_activities where garden_id=$1', [garden])).count),
    0,
  );
  const [swap] = await schedule(draft, info, [work('layout')]);
  await record(await save(garden, original), mulchDate);
  await assert.rejects(done(swap, plantingDate), { code: 'P4512' });
  await assert.rejects(schedule(draft, info, [work('other')]), { code: '40001' });
  assert.equal((await one('select status from public.garden_activities where id=$1', [swap.id])).status, 'planned');
  const moved = await scene(await done(swap, mulchDate));
  assert.equal(moved.beds[0].areaPlan.areas[0].xCm, 125);
});

test('the seedbed ledger and scoped transplant advance together', async () => {
  const garden = await createGarden(
    layout([{ ...cropArea, kind: 'unplanted', prepared: true, pattern: undefined, mulch: [] }, neighbour]),
  );
  const plant = cropArea.pattern.plant;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }],
        manual: [],
      },
    }),
  );
  const info = await review(draft);
  const [sow, transplant] = await schedule(draft, info, [
    work('seedbed_sowing', '2026-03-02', {
      bedId: '',
      seedbedPlan: [{ plant, planned: 4, buffer: 0, sources: [source] }],
    }),
    work('transplant', plantingDate, {
      ...areaScope,
      seedbedPlan: [{ plant, planned: 4, buffer: 0, sources: [source] }],
    }),
  ]);
  await assert.rejects(completeSeedbed(transplant, plantingDate, 4), { code: 'P4501' });
  assert.equal(
    (await one('select status from public.garden_activities where id=$1', [transplant.id])).status,
    'planned',
  );
  assert.equal((await completeSeedbed(sow, '2026-03-02', 4)).completion_record_id, null);
  const transplanted = await completeSeedbed(transplant, plantingDate, 3);
  const areas = (await scene(transplanted)).beds[0].areaPlan.areas;
  assert.equal(areas[0].kind, 'rows');
  assert.deepEqual(areas[0].mulch, []);
  assert.deepEqual(areas[1], neighbour);
  const event = await one('select changes from public.garden_seedbed_events where activity_id=$1', [transplant.id]);
  assert.equal(event.changes[0].transplanted, 3);
});

test('twenty transplant positions can be assigned and recorded over several visits', async () => {
  const area = { ...cropArea, lengthCm: 125, rowCount: 5 };
  const { pattern, ...bounds } = area;
  const plant = pattern.plant;
  const garden = await createGarden(layout([{ ...bounds, kind: 'unplanted', prepared: true }, neighbour]));
  const destination = { bedId: bed.id, areaId: area.id, bedName: bed.name, areaNumber: 1, count: 20 };
  const seedbedPlan = [{ plant, planned: 20, buffer: 0, sources: [destination] }];
  const document = layout([area, neighbour], {
    seedbed: {
      links: [{ bedId: bed.id, areaId: area.id, cropKey: plant.id, transplantOnly: true }],
      manual: [],
    },
  });
  const draft = await save(garden, document);
  const positions = Array.from({ length: 20 }, (_, index) => `${Math.floor(index / 4)}:0:${index % 4}`);
  const batch = (positions, date = plantingDate, source = 'external') =>
    work('transplant', date, {
      ...areaScope,
      seedbedPlan,
      transplantBatch: { cropKey: plant.id, positions, source },
    });
  const actual = (positions) => [{ actual: positions.length, positions, lost: 0, discarded: 0 }];
  const complete = (task, date, positions, request = id()) =>
    one('select * from public.complete_garden_activity($1,$2,$3,$4,$5,$6,true,$7)', [
      garden,
      task.id,
      task.version,
      request,
      date,
      '',
      actual(positions),
    ]);
  const info = await review(draft);
  await assert.rejects(schedule(draft, info, [batch(['0:0:20'])]), { code: 'P4525' });
  await assert.rejects(schedule(draft, info, [batch([positions[0], positions[0]])]), { code: 'P4525' });
  const [monday] = await schedule(draft, info, [batch(positions.slice(0, 8))]);
  assert.equal(monday.seedbed_plan[0].planned, 8);
  const otherDraft = await save(garden, document);
  assert.deepEqual(
    (await review(otherDraft)).transplantReservations.map((row) => row.id),
    [monday.id],
  );
  await assert.rejects(schedule(otherDraft, await review(otherDraft), [batch(positions.slice(7, 9), mulchDate)]), {
    code: 'P4513',
  });
  const [thursday] = await schedule(draft, await review(draft), [batch(positions.slice(8), mulchDate)]);
  await assert.rejects(complete(monday, plantingDate, positions.slice(7, 9)), { code: 'P4525' });
  const request = id();
  const first = await complete(monday, plantingDate, positions.slice(0, 6), request);
  assert.deepEqual(first.completed_transplant_positions, positions.slice(0, 6));
  assert.deepEqual(await complete(monday, plantingDate, positions.slice(0, 6), request), first);
  assert.deepEqual((await scene(first)).beds[0].areaPlan.areas[0].occupiedPlantPositions, positions.slice(0, 6));
  assert.deepEqual(
    (await review(draft)).transplantReservations.map((row) => row.id),
    [thursday.id],
  );
  const completedSummary = (await review(draft)).related.find((row) => row.id === monday.id);
  assert.deepEqual(completedSummary.completedTransplantPositions, positions.slice(0, 6));
  const [cancelled] = await schedule(draft, await review(draft), [batch(positions.slice(6, 8), mulchDate)]);
  await revise(cancelled, { cancel: true });
  assert.deepEqual(
    (await review(draft)).transplantReservations.map((row) => row.id),
    [thursday.id],
  );
  const second = await complete(thursday, mulchDate, positions.slice(8));
  assert.deepEqual((await scene(second)).beds[0].areaPlan.areas[0].occupiedPlantPositions, [
    ...positions.slice(0, 6),
    ...positions.slice(8),
  ]);
  const last = await recordActivity(draft, await review(draft), batch(positions.slice(6, 8)), '2026-03-07', {
    actual: actual(positions.slice(6, 8)),
  });
  assert.deepEqual((await scene(last)).beds[0].areaPlan.areas[0], area);
  assert.deepEqual((await scene(first)).beds[0].areaPlan.areas[0].occupiedPlantPositions, positions.slice(0, 6));
  assert.equal(
    (await db.query('select 1 from public.garden_seedbed_events where garden_id=$1', [garden])).rows.length,
    0,
  );
});

test('a calendar batch keeps its identity when its positions and seedling split are edited', async () => {
  const { pattern, ...bounds } = cropArea;
  const plant = pattern.plant;
  const garden = await createGarden(layout([{ ...bounds, kind: 'unplanted', prepared: true }, neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }],
        manual: [],
      },
    }),
  );
  const seedbedPlan = [
    {
      plant,
      planned: 6,
      buffer: 0,
      sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 6 }],
    },
  ];
  const batch = (positions, seedbedCount) => ({
    positions,
    cropKey: plant.id,
    source: seedbedCount ? 'seedbed' : 'external',
    seedbedCount,
  });
  const transplant = (value, date = plantingDate) =>
    work('transplant', date, { ...areaScope, seedbedPlan, transplantBatch: value });
  const info = await review(draft);
  await recordActivity(draft, info, work('seedbed_sowing', '', { bedId: '', seedbedPlan }), '2026-03-02', {
    actual: [{ actual: 6, lost: 0, discarded: 0 }],
  });
  const [monday, thursday] = await schedule(draft, await review(draft), [
    transplant(batch(['0:0:0', '0:0:1'], 1)),
    transplant(batch(['1:0:0', '1:0:1'], 0), mulchDate),
  ]);
  await assert.rejects(schedule(draft, await review(draft), [transplant(batch(['0:0:2'], 0))]), { code: 'P4526' });
  const reviseBatch = (value, request = id()) =>
    one('select * from public.revise_garden_transplant($1,$2,$3,$4,$5,$6)', [
      garden,
      monday.id,
      monday.version,
      request,
      plantingDate,
      value,
    ]);
  await assert.rejects(reviseBatch(batch(['1:0:0'], 1)), { code: 'P4513' });
  await assert.rejects(reviseBatch(batch(['0:0:0'], 2)), { code: 'P4525' });
  const pairing = batch(['0:0:0', '0:0:1', '0:0:2'], 2);
  const request = id();
  const updated = await reviseBatch(pairing, request);
  assert.equal(updated.id, monday.id);
  assert.equal(updated.version, monday.version + 1);
  assert.deepEqual(updated.activity_changes[0].transplantBatch, pairing);
  assert.deepEqual(await reviseBatch(pairing, request), updated);
  await assert.rejects(reviseBatch(batch(['0:0:0', '0:0:1'], 2), request), { code: '22023' });
  await assert.rejects(reviseBatch(pairing), { code: '40001' });
  const complete = (actual) =>
    one('select * from public.complete_garden_activity($1,$2,$3,$4,$5,$6,true,$7)', [
      garden,
      updated.id,
      updated.version,
      id(),
      plantingDate,
      '',
      [actual],
    ]);
  const actual = { actual: 2, positions: ['0:0:0', '0:0:2'], lost: 0, discarded: 0 };
  await assert.rejects(complete(actual), { code: 'P4525' });
  const done = await complete({ ...actual, seedbedCount: 1 });
  assert.equal(done.completed_transplant_seedbed_count, 1);
  assert.deepEqual((await scene(done)).beds[0].areaPlan.areas[0].occupiedPlantPositions, actual.positions);
  assert.equal(
    (await one('select changes from public.garden_seedbed_events where activity_id=$1', [done.id])).changes[0]
      .transplanted,
    1,
  );
  assert.equal(
    (await one('select version from public.garden_activities where id=$1', [thursday.id])).version,
    thursday.version,
  );
});

test('equal sowing batches on separate dates retain independent quantities and stable transplant links', async () => {
  const { pattern, ...bounds } = cropArea;
  const plant = pattern.plant;
  const garden = await createGarden(layout([{ ...bounds, kind: 'unplanted', prepared: true }, neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [{ plant, seeds: 3 }],
      },
    }),
  );
  const line = {
    plant,
    planned: 2,
    buffer: 0,
    sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 2 }],
  };
  const firstBatch = id(),
    secondBatch = id();
  const sow = (date, sowingBatchId) => work('seedbed_sowing', date, { bedId: '', seedbedPlan: [line], sowingBatchId });
  const transplant = (date, positions, sowingBatchId) =>
    work('transplant', date, {
      ...areaScope,
      seedbedPlan: [line],
      transplantBatch: { positions, cropKey: plant.id, source: 'seedbed', seedbedCount: 2, sowingBatchId },
    });
  const info = await review(draft);
  const [first, second, monday, thursday] = await schedule(draft, info, [
    sow('2026-03-01', firstBatch),
    sow('2026-03-02', secondBatch),
    transplant(plantingDate, ['0:0:0', '0:0:1'], firstBatch),
    transplant(mulchDate, ['1:0:0', '1:0:1'], secondBatch),
  ]);
  assert.deepEqual(
    [first, second].map((task) => task.sowing_batch_id),
    [firstBatch, secondBatch],
  );
  assert.deepEqual(
    [monday, thursday].map((task) => task.activity_changes[0].transplantBatch.sowingBatchId),
    [firstBatch, secondBatch],
  );
  await assert.rejects(schedule(draft, await review(draft), [sow('2026-03-02', id())]), { code: 'P4513' });
  const changed = await one('select * from public.revise_garden_transplant($1,$2,$3,$4,$5,$6)', [
    garden,
    thursday.id,
    thursday.version,
    id(),
    mulchDate,
    { ...thursday.activity_changes[0].transplantBatch, sowingBatchId: firstBatch },
  ]);
  assert.equal(changed.id, thursday.id);
  assert.equal(changed.activity_changes[0].transplantBatch.sowingBatchId, firstBatch);
  const moved = await revise(changed, { date: '2026-03-08' });
  assert.equal(moved.activity_changes[0].transplantBatch.sowingBatchId, firstBatch);
  const dates = await db.query(
    "select planned_date::text from public.garden_activities where garden_id=$1 and activity_type='seedbed_sowing' order by planned_date",
    [garden],
  );
  assert.deepEqual(
    dates.rows.map((row) => row.planned_date),
    ['2026-03-01', '2026-03-02'],
  );
  await completeSeedbed(first, '2026-03-01', 1);
  await completeSeedbed(second, '2026-03-02', 3);
  const ledger = await db.query(
    "select changes from public.garden_seedbed_events where garden_id=$1 and kind='seedbed_sowing' order by event_date",
    [garden],
  );
  assert.deepEqual(
    ledger.rows.map(({ changes }) => changes[0].sown),
    [1, 3],
  );
  const related = (await review(draft)).related;
  assert.deepEqual(
    related
      .filter((row) => row.type === 'seedbed_sowing')
      .map((row) => row.sowingBatchId)
      .sort(),
    [firstBatch, secondBatch].sort(),
  );
});

test('seedbed sowing can store a quantity above the transplant position limit', async () => {
  const { pattern, ...bounds } = cropArea;
  const plant = pattern.plant;
  const garden = await createGarden(layout([{ ...bounds, kind: 'unplanted', prepared: true }, neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, sowCount: 25000 }],
        manual: [],
      },
    }),
  );
  const sow = (count) =>
    work('seedbed_sowing', baselineDate, {
      bedId: '',
      seedbedPlan: [
        {
          plant,
          planned: count,
          buffer: 0,
          sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count }],
        },
      ],
    });
  const info = await review(draft);
  await assert.rejects(schedule(draft, info, [sow(2000001)]), { code: 'P4502' });
  const [task] = await schedule(draft, info, [sow(25000)]);
  assert.equal(task.seedbed_plan[0].planned, 25000);
});

test('seedbed position completion is atomic and different crops retain distinct positions', async () => {
  const area = { ...cropArea, pattern: { ...patternArea('in-row').pattern, sequence: 'shifted' } };
  const { pattern, ...bounds } = area;
  const [a, b] = pattern.entries.map((entry) => entry.plant);
  const garden = await createGarden(layout([{ ...bounds, kind: 'unplanted', prepared: true }, neighbour]));
  const draft = await save(
    garden,
    layout([area, neighbour], {
      seedbed: {
        links: [a, b].map((plant) => ({ bedId: bed.id, areaId: area.id, cropKey: plant.id })),
        manual: [],
      },
    }),
  );
  const line = (plant) => [
    {
      plant,
      planned: 3,
      buffer: 0,
      sources: [{ bedId: bed.id, areaId: area.id, bedName: bed.name, areaNumber: 1, count: 3 }],
    },
  ];
  const batch = (plant, positions, source) =>
    work('transplant', plantingDate, {
      ...areaScope,
      seedbedPlan: line(plant),
      transplantBatch: { cropKey: plant.id, positions, source },
    });
  const actual = (positions, lost = 0) => [{ actual: positions.length, positions, lost, discarded: 0 }];
  await assert.rejects(schedule(draft, await review(draft), [batch(a, ['1:1:0'], 'seedbed')]), { code: 'P4525' });
  const before = await review(draft);
  const withLoss = actual(['0:0:0'], 1);
  await assert.rejects(
    recordActivity(draft, before, batch(a, ['0:0:0'], 'seedbed'), plantingDate, { actual: withLoss }),
    { code: 'P4501' },
  );
  assert.equal((await review(draft)).baseId, before.baseId);
  assert.deepEqual((await review(draft)).transplantReservations, []);
  await recordActivity(draft, before, work('seedbed_sowing', '', { bedId: '', seedbedPlan: line(a) }), '2026-03-02', {
    actual: [{ actual: 3, lost: 0, discarded: 0 }],
  });
  const first = await recordActivity(draft, await review(draft), batch(a, ['0:0:0'], 'seedbed'), plantingDate, {
    actual: withLoss,
  });
  const ledger = await one('select changes from public.garden_seedbed_events where activity_id=$1', [first.id]);
  assert.deepEqual(
    ledger.changes.map((change) => [change.transplanted, change.lost]),
    [[1, 1]],
  );
  const [reserved] = await schedule(draft, await review(draft), [batch(b, ['1:1:0'], 'external')]);
  await one('select * from public.unplan_garden_activity($1,$2,$3,$4,$5)', [
    garden,
    draft.id,
    draft.version,
    reserved.id,
    reserved.version,
  ]);
  const second = await recordActivity(draft, await review(draft), batch(b, ['1:1:0'], 'external'), mulchDate, {
    actual: actual(['1:1:0']),
  });
  assert.deepEqual((await scene(second)).beds[0].areaPlan.areas[0].occupiedPlantPositions, ['0:0:0', '1:1:0']);
  const [oldLayout] = await schedule(draft, await review(draft), [batch(b, ['0:1:1'], 'external')]);
  await record(await save(garden, layout([{ ...area, xCm: 5 }, neighbour])), '2026-03-06');
  await assert.rejects(
    one('select * from public.complete_garden_activity($1,$2,$3,$4,$5,$6,true,$7)', [
      garden,
      oldLayout.id,
      oldLayout.version,
      id(),
      '2026-03-07',
      '',
      actual(['0:1:1']),
    ]),
    { code: 'P4510' },
  );
  assert.equal(
    (await one('select status from public.garden_activities where id=$1', [oldLayout.id])).status,
    'planned',
  );
});

test('crops in one area can be scheduled and recorded independently without planting the other crops early', async () => {
  const { pattern: _pattern, ...bounds } = cropArea;
  const prepared = { ...bounds, kind: 'unplanted', prepared: true };
  const garden = await createGarden(layout([prepared, neighbour]));
  const mixed = { ...cropArea, pattern: patternArea('alternating').pattern };
  const plants = mixed.pattern.entries.map(({ plant }) => plant);
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const draft = await save(
    garden,
    layout([mixed, neighbour], {
      seedbed: {
        links: plants.map(({ id }) => ({ bedId: bed.id, areaId: cropArea.id, cropKey: id })),
        manual: [],
      },
    }),
  );
  const info = await review(draft);
  const lines = plants.map((plant) => ({ plant, planned: 4, buffer: 0, sources: [source] }));
  const [a, b, sowA, sowB] = await schedule(draft, info, [
    work('transplant', mulchDate, { ...areaScope, transplantCropKey: plants[0].id, seedbedPlan: [lines[0]] }),
    work('transplant', plantingDate, { ...areaScope, transplantCropKey: plants[1].id, seedbedPlan: [lines[1]] }),
    ...lines.map((line) => work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: [line] })),
  ]);
  assert.deepEqual(
    [a, b].map((task) => task.activity_changes[0].cropKey),
    plants.map(({ id }) => id),
  );
  await assert.rejects(
    schedule(draft, info, [
      work('transplant', plantingDate, { ...areaScope, transplantCropKey: plants[0].id, seedbedPlan: [lines[0]] }),
    ]),
    { code: 'P4513' },
  );
  await completeSeedbed(sowA, '2026-03-02', 4);
  await completeSeedbed(sowB, '2026-03-02', 4);
  const first = await completeSeedbed(b, plantingDate, 3);
  const partial = (await scene(first)).beds[0].areaPlan.areas[0];
  assert.deepEqual(partial.pattern, mixed.pattern);
  assert.deepEqual(partial.pendingTransplantCropKeys, [plants[0].id]);
  assert.deepEqual(partial.mulch, mixed.mulch);
  assert.equal((await one('select status from public.garden_activities where id=$1', [a.id])).status, 'planned');
  await assert.rejects(
    schedule(draft, await review(draft), [
      work('transplant', mulchDate, { ...areaScope, transplantCropKey: plants[1].id, seedbedPlan: [lines[1]] }),
    ]),
    { code: 'P4513' },
  );
  const second = await completeSeedbed(a, mulchDate, 2);
  const finalArea = (await scene(second)).beds[0].areaPlan.areas[0];
  assert.deepEqual(finalArea, mixed);
  await assert.rejects(
    schedule(draft, await review(draft), [
      work('transplant', mulchDate, { ...areaScope, transplantCropKey: plants[1].id, seedbedPlan: [lines[1]] }),
    ]),
    { code: 'P4513' },
  );
  assert.deepEqual((await scene(first)).beds[0].areaPlan.areas[0], partial);
  const ledger = await db.query(
    "select changes from public.garden_seedbed_events where garden_id=$1 and kind='transplant' order by event_date",
    [garden],
  );
  assert.deepEqual(
    ledger.rows.map(({ changes: [change] }) => [change.plant.id, change.transplanted]),
    [
      [plants[1].id, 3],
      [plants[0].id, 2],
    ],
  );
});

test('a second crop can be added after recording the first transplant directly', async () => {
  const { pattern: _pattern, ...bounds } = cropArea;
  const garden = await createGarden(layout([{ ...bounds, kind: 'unplanted', prepared: true }, neighbour]));
  const mixed = { ...cropArea, pattern: patternArea('alternating').pattern };
  const plants = mixed.pattern.entries.map(({ plant }) => plant);
  const destination = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const links = plants.map(({ id }) => ({ bedId: bed.id, areaId: cropArea.id, cropKey: id, transplantOnly: true }));
  const target = (count) => layout([mixed, neighbour], { seedbed: { links: links.slice(0, count), manual: [] } });
  const firstDraft = await save(garden, target(1));
  const line = (plant) => [{ plant, planned: 4, buffer: 0, sources: [destination] }];
  const quantities = [{ actual: 4, lost: 0, discarded: 0 }];
  const complete = async (draft, plant, date) => {
    await recordActivity(
      draft,
      await review(draft),
      work('seedbed_sowing', '', { bedId: '', seedbedPlan: line(plant) }),
      '2026-03-02',
      { actual: quantities },
    );
    return recordActivity(
      draft,
      await review(draft),
      work('transplant', '', { ...areaScope, transplantCropKey: plant.id, seedbedPlan: line(plant) }),
      date,
      { actual: quantities },
    );
  };
  const first = await complete(firstDraft, plants[0], plantingDate);
  assert.deepEqual((await scene(first)).beds[0].areaPlan.areas[0].pendingTransplantCropKeys, [plants[1].id]);
  const next = await save(garden, target(2), firstDraft.id, firstDraft.version);
  const second = await complete(next, plants[1], mulchDate);
  assert.deepEqual((await scene(second)).beds[0].areaPlan.areas[0], mixed);
});

test('saving crop removal in a draft preserves scheduled work and the recorded seedbed ledger', async () => {
  const { pattern, rowCount, rowSpacingCm, rowDirection, ...bounds } = cropArea;
  const cleared = { ...bounds, kind: 'unplanted', prepared: true, mulch: [] };
  const garden = await createGarden(layout([cleared, neighbour]));
  const plant = pattern.plant;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [{ plant, seeds: 2 }] },
    }),
  );
  const info = await review(draft);
  const [sowing, transplant] = await schedule(draft, info, [
    work('seedbed_sowing', '2026-03-02', {
      bedId: '',
      seedbedPlan: [{ plant, planned: 6, buffer: 2, sources: [source] }],
    }),
    work('transplant', plantingDate, {
      ...areaScope,
      seedbedPlan: [{ plant, planned: 4, buffer: 0, sources: [source] }],
    }),
  ]);
  await completeSeedbed(sowing, '2026-03-02', 6);
  const readTask = (task) =>
    one('select status,version,seedbed_plan,planned_snapshot from public.garden_activities where id=$1', [task.id]);
  const readStock = () => one('select changes from public.garden_seedbed_events where activity_id=$1', [sowing.id]);
  const tasksBefore = await Promise.all([readTask(sowing), readTask(transplant)]);
  const stockBefore = await readStock();
  const expected = layout([{ ...cleared, mulch: layers }, neighbour], { seedbed: { links: [], manual: [] } });
  const updated = await save(garden, expected, draft.id, draft.version);
  await assert.rejects(save(garden, draft.document, draft.id, draft.version), { code: '40001' });
  assert.deepEqual(updated.document, expected);
  assert.equal((await one('select version from public.garden_drafts where id=$1', [draft.id])).version, 2);
  assert.deepEqual(
    (await review(updated)).proposals.map((proposal) => proposal.type),
    ['mulch'],
  );
  assert.deepEqual(await Promise.all([readTask(sowing), readTask(transplant)]), tasksBefore);
  assert.deepEqual(await readStock(), stockBefore);
  assert.equal(stockBefore.changes[0].sown, 6);
});

test('cancelling scheduled sowing or transplanting leaves the other activity scheduled', async () => {
  const garden = await createGarden(layout([neighbour]));
  const plant = cropArea.pattern.plant;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 2, count: 4 };
  const draft = await save(
    garden,
    layout([neighbour, cropArea], {
      seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [] },
    }),
  );
  const lines = [{ plant, planned: 4, buffer: 0, sources: [source] }];
  const sowingWork = work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: lines });
  const info = await review(draft);
  const [sowing, transplant] = await schedule(draft, info, [
    sowingWork,
    work('transplant', plantingDate, { ...areaScope, seedbedPlan: lines }),
  ]);
  const cancel = (task) => revise(task, { notes: task.notes, cancel: true });
  const scheduledIds = async () =>
    (await review(draft)).related.filter((task) => task.status === 'planned').map((task) => task.id);

  assert.equal((await cancel(sowing)).status, 'cancelled');
  assert.deepEqual(await scheduledIds(), [transplant.id]);
  const [replacementSowing] = await schedule(draft, await review(draft), [sowingWork]);
  assert.equal((await cancel(transplant)).status, 'cancelled');
  assert.deepEqual(await scheduledIds(), [replacementSowing.id]);
  assert.deepEqual(
    (await one('select document from public.garden_drafts where id=$1', [draft.id])).document,
    draft.document,
  );
});

test('unplan releases just the matching draft activity and permits rescheduling it', async () => {
  const garden = await createGarden(layout([neighbour]));
  const plant = cropArea.pattern.plant;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 2, count: 4 };
  const draft = await save(
    garden,
    layout([neighbour, cropArea], {
      seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [] },
    }),
  );
  const lines = [{ plant, planned: 4, buffer: 0, sources: [source] }];
  const sowingWork = work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: lines });
  const transplantWork = work('transplant', plantingDate, { ...areaScope, seedbedPlan: lines });
  const [sowing, transplant] = await schedule(draft, await review(draft), [sowingWork, transplantWork]);
  const unplan = (task, draftVersion = draft.version, taskVersion = task.version, draftId = draft.id) =>
    db.query('select public.unplan_garden_activity($1,$2,$3,$4,$5)', [
      garden,
      draftId,
      draftVersion,
      task.id,
      taskVersion,
    ]);
  const otherDraft = await save(garden, draft.document);
  await assert.rejects(unplan(transplant, otherDraft.version, transplant.version, otherDraft.id), { code: '42501' });
  await assert.rejects(unplan(transplant, draft.version + 1), { code: '40001' });
  await assert.rejects(unplan(transplant, draft.version, transplant.version + 1), { code: '40001' });
  await user(outsider);
  await assert.rejects(unplan(transplant), { code: '42501' });
  await user(owner);

  await unplan(transplant);
  await unplan(transplant);
  assert.equal(await one('select id from public.garden_activities where id=$1', [transplant.id]), undefined);
  assert.deepEqual(
    (await review(draft)).related.map((task) => task.id),
    [sowing.id],
  );
  assert.deepEqual(await one('select document,version from public.garden_drafts where id=$1', [draft.id]), {
    document: draft.document,
    version: draft.version,
  });
  const [replacement] = await schedule(draft, await review(draft), [{ ...transplantWork, plannedDate: mulchDate }]);
  assert.notEqual(replacement.id, transplant.id);
  assert.deepEqual(replacement.seedbed_plan, lines);
  const completedSowing = await completeSeedbed(sowing, '2026-03-02', 4);
  await assert.rejects(unplan(completedSowing), { code: '40001' });
  await record(draft, today);
  await assert.rejects(unplan(replacement), { code: 'P4514' });
});

test('a saved draft can drop the transplant area and schedule the sowing seeds without a destination', async () => {
  const garden = await createGarden();
  const plant = cropArea.pattern.plant;
  const draft = await save(
    garden,
    layout([cropArea], {
      seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [{ plant, seeds: 2 }] },
    }),
  );
  const updated = await save(
    garden,
    layout([], { seedbed: { links: [], manual: [{ plant, seeds: 6 }] } }),
    draft.id,
    draft.version,
  );
  assert.deepEqual(updated.document.beds[0].areaPlan.areas, []);
  const info = await review(updated);
  assert.equal(
    info.proposals.some((proposal) => proposal.areaId === cropArea.id),
    false,
  );
  const lines = [{ plant, planned: 6, buffer: 6, sources: [] }];
  const [sowing] = await schedule(updated, info, [
    work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: lines }),
  ]);
  assert.deepEqual(sowing.seedbed_plan, lines);
  assert.equal(sowing.status, 'planned');
});

test('a saved transplant-only link still accepts independent transplant work', async () => {
  const garden = await createGarden();
  const plant = cropArea.pattern.plant;
  const link = { bedId: bed.id, areaId: cropArea.id, cropKey: plant.id };
  const draft = await save(garden, layout([cropArea], { seedbed: { links: [link], manual: [{ plant, seeds: 3 }] } }));
  const updated = await save(
    garden,
    layout([cropArea], {
      seedbed: { links: [{ ...link, transplantOnly: true }], manual: [] },
    }),
    draft.id,
    draft.version,
  );
  assert.deepEqual(updated.document.seedbed, { links: [{ ...link, transplantOnly: true }], manual: [] });
  const lines = [
    {
      plant,
      planned: 4,
      buffer: 0,
      sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 }],
    },
  ];
  const [transplant] = await schedule(updated, await review(updated), [
    work('transplant', plantingDate, { ...areaScope, seedbedPlan: lines }),
  ]);
  assert.deepEqual(transplant.seedbed_plan, lines);
  assert.equal(transplant.status, 'planned');
});

test('shared editors can schedule and reschedule; outsiders cannot inspect or save schedules', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const info = await review(draft);
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  await user(outsider);
  await assert.rejects(review(draft), { code: '42501' });
  await assert.rejects(schedule(draft, info, [work('care')]), { code: '42501' });
  await user(editor);
  const [task] = await schedule(draft, info, [work('care')]);
  const request = id();
  const revised = await revise(task, { date: mulchDate, request });
  assert.equal(revised.planned_date.toISOString().slice(0, 10), mulchDate);
  assert.deepEqual(await revise(task, { date: mulchDate, request }), revised);
  await assert.rejects(revise(task, { date: plantingDate, request }), { code: '22023' });
  await assert.rejects(revise(task, { date: plantingDate }), { code: '40001' });
  await user(owner);
  await assert.rejects(revise(task, { date: mulchDate, request }), { code: '40001' });
  await user(editor);
  assert.equal((await revise(revised, { cancel: true })).status, 'cancelled');
  await assert.rejects(revise(revised, { cancel: true }), { code: '40001' });
  await user(owner);
});

test('resizing an area clears incompatible planting as an explicit preparation step', async () => {
  const established = {
    ...cropArea,
    pattern: {
      ...cropArea.pattern,
      plant: {
        ...cropArea.pattern.plant,
        borderDistanceCm: 40,
      },
    },
    rowCount: 1,
  };
  const resized = { ...cropArea, widthCm: 60, rowCount: 1 };
  const garden = await createGarden(layout([established, neighbour]));
  const draft = await save(garden, layout([resized, neighbour]));
  const info = await review(draft);
  assert.deepEqual(
    info.proposals.map((row) => row.type),
    ['layout', 'planting'],
  );
  assert.equal(info.proposals[0].changes[0].facet, 'prepare-area');
  const amendment = {
    id: 'bed-amendment-advice:compost',
    text: 'Apply 720 g of finished plant compost in Area 1.',
    done: false,
  };
  const [prepare, plant] = await schedule(draft, info, [
    { ...work('layout', '2026-03-02', areaScope), workItems: [amendment] },
    work('planting', plantingDate, areaScope),
  ]);
  assert.deepEqual(prepare.work_items, [amendment]);
  const completed = await done(prepare, '2026-03-02');
  assert.deepEqual(completed.work_items, [amendment]);
  const prepared = (await scene(completed)).beds[0].areaPlan.areas[0];
  assert.equal(prepared.kind, 'unplanted');
  assert.equal(prepared.widthCm, 60);
  assert.deepEqual(prepared.mulch, layers);
  const planted = (await scene(await done(plant, plantingDate))).beds[0].areaPlan.areas[0];
  assert.equal(planted.kind, 'rows');
  assert.equal(planted.widthCm, 60);
  assert.equal(planted.prepared, undefined);
});

const greenArea = {
  id: cropArea.id,
  name: '',
  kind: 'broadcast',
  purpose: 'green_manure',
  xCm: cropArea.xCm,
  yCm: cropArea.yCm,
  widthCm: cropArea.widthCm,
  lengthCm: cropArea.lengthCm,
  density: 12,
  densityUnit: 'g_m2',
  mulch: layers,
  sowing: {
    kind: 'mixture',
    mixture: {
      id: 'cover-mix',
      name: 'Spring cover',
      notes: '',
      version: 1,
      components: [{ plant: cropArea.pattern.plant, percentage: 100 }],
    },
  },
};

const cutRow = (profile = 'spring', sowingId) => ({
  ...work('mulch', '2026-03-08', areaScope),
  title: 'Cut green manure for mulch',
  greenManureCut: { profile, sowingId, nextCropDate: '2026-03-09' },
});

const greenSowingRow = { ...work('planting', plantingDate, areaScope), greenManureSowing: true };

const unplan = (draft, task) =>
  db.query('select public.unplan_garden_activity($1,$2,$3,$4,$5)', [
    draft.garden_id,
    draft.id,
    draft.version,
    task.id,
    task.version,
  ]);

const reviseGreenTask = (task, date, cancel = false) => revise(task, { date, cancel });

test('a linked green manure cut records the current area as mulch once and preserves its other layers', async () => {
  const garden = await createGarden(layout([cropArea, neighbour]));
  const draft = await save(garden, layout([greenArea, neighbour]));
  const info = await review(draft);
  const request = id();
  await asAdmin();
  await db.query(
    "update public.mulch_types set estimate_mode='bulk', default_depth_cm=2 where name='Green manure cuttings'",
  );
  await user(owner);
  const [sowing, cut] = await schedule(draft, info, [greenSowingRow, cutRow()], request);
  assert.equal(cut.green_manure_cut.sowingId, sowing.id);
  assert.equal(cut.green_manure_cut.material.defaultDepthCm, 2);
  await asAdmin();
  await db.query(
    "update public.mulch_types set estimate_mode=null, default_depth_cm=null where name='Green manure cuttings'",
  );
  await user(owner);
  assert.deepEqual(
    (await schedule(draft, info, [greenSowingRow, cutRow()], request)).map((task) => task.id),
    [sowing.id, cut.id],
  );
  await assert.rejects(schedule(draft, info, [cutRow('spring', sowing.id)]), { code: 'P4513' });
  await assert.rejects(done(cut, '2026-03-08'), { code: 'P4515' });
  await assert.rejects(unplan(draft, sowing), { code: 'P4516' });
  await assert.rejects(reviseGreenTask(sowing, plantingDate, true), { code: 'P4516' });
  await assert.rejects(reviseGreenTask(cut, '2026-03-02'), { code: 'P4519' });
  await done(sowing, '2026-03-04');
  assert.equal((await review(draft)).related.find((task) => task.id === sowing.id).completedDate, '2026-03-04');
  await assert.rejects(done(cut, plantingDate), { code: 'P4512' });

  const additionalLayer = { id: 'leaves-layer', material: { id: 'leaves', name: 'Leaves', version: 1, notes: '' } };
  const mulchingDraft = await save(garden, layout([{ ...greenArea, mulch: [...layers, additionalLayer] }, neighbour]));
  const [mulch] = await schedule(mulchingDraft, await review(mulchingDraft), [work('mulch', mulchDate, areaScope)]);
  await done(mulch, mulchDate);

  const completionRequest = id();
  const completed = await done(cut, '2026-03-08', completionRequest);
  assert.equal((await done(cut, '2026-03-08', completionRequest)).completion_record_id, completed.completion_record_id);
  const [area, beside] = (await scene(completed)).beds[0].areaPlan.areas;
  assert.equal(area.kind, 'unplanted');
  assert.equal(area.id, greenArea.id);
  assert.equal(area.widthCm, greenArea.widthCm);
  assert.equal(area.lengthCm, greenArea.lengthCm);
  assert.deepEqual(area.mulch.slice(0, -1), [...layers, additionalLayer]);
  assert.equal(area.mulch.at(-1).material.name, 'Green manure cuttings');
  assert.equal(area.mulch.at(-1).material.categoryCode, 'organic');
  assert.equal(area.mulch.at(-1).material.defaultDepthCm, 2);
  assert.equal(beside.id, neighbour.id);
  assert.deepEqual(beside.mulch, []);
  assert.equal((await review(draft)).related.find((task) => task.id === cut.id).status, 'completed');
});

test('green manure cutting can be unplanned and scheduled again for its recorded sowing', async () => {
  const garden = await createGarden(layout([cropArea]));
  const draft = await save(garden, layout([greenArea]));
  const info = await review(draft);
  await assert.rejects(schedule(draft, info, [greenSowingRow, { ...cutRow(), plannedDate: '2026-03-02' }]), {
    code: 'P4519',
  });
  assert.equal((await review(draft)).related.length, 0);
  const [sowing, firstCut] = await schedule(draft, info, [greenSowingRow, cutRow('autumn')]);
  await done(sowing, plantingDate);
  await unplan(draft, firstCut);
  const fresh = await review(draft);
  assert.equal(fresh.related.find((task) => task.id === sowing.id).status, 'completed');
  const [secondCut] = await schedule(draft, fresh, [cutRow('autumn', sowing.id)]);
  assert.equal(secondCut.green_manure_cut.sowingId, sowing.id);
  assert.equal((await reviseGreenTask(secondCut, secondCut.planned_date, true)).status, 'cancelled');
  const [replacement] = await schedule(draft, await review(draft), [cutRow('autumn', sowing.id)]);
  assert.equal(replacement.green_manure_cut.profile, 'autumn');
});

test('green manure cutting leaves history intact if the area has no layer capacity or has a replacement crop', async () => {
  const fullLayers = Array.from({ length: 8 }, (_, index) => ({ ...layers[0], id: `layer-${index}` }));
  const garden = await createGarden(layout([{ ...cropArea, mulch: fullLayers }]));
  const draft = await save(garden, layout([{ ...greenArea, mulch: fullLayers }]));
  const [sowing, cut] = await schedule(draft, await review(draft), [greenSowingRow, cutRow()]);
  await done(sowing, plantingDate);
  await assert.rejects(done(cut, '2026-03-08'), { code: 'P4517' });
  const replacement = await save(garden, layout([{ ...cropArea, mulch: fullLayers }]));
  const [plant] = await schedule(replacement, await review(replacement), [work('planting', mulchDate, areaScope)]);
  await done(plant, mulchDate);
  await assert.rejects(done(cut, '2026-03-08'), { code: 'P4518' });
  assert.equal(
    (await one('select status,completion_record_id from public.garden_activities where id=$1', [cut.id]))
      .completion_record_id,
    null,
  );
  assert.equal((await review(draft)).related.find((task) => task.id === cut.id).status, 'planned');
});
