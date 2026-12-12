import { installStorageFixture } from '../gardens/storage-fixture.mjs';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { patternArea, patternPlan } from '../planting/pattern-fixtures.mjs';

const db = new PGlite();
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
const cropArea = { ...patternArea('single'), id: 'tomatoes', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100, mulch: layers };
const neighbour = { ...cropArea, id: 'neighbour', xCm: 125, mulch: [] };
const layout = (areas, extra) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }], ...extra });
const one = async (sql, args) => (await db.query(sql, args)).rows[0];
async function user(userId) {
  await db.exec('reset role; set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
}

const save = (garden, document, draftId = id(), version = null) =>
  one('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [garden, draftId, version, id(), 'Plan', document]);
const record = (draft, date) => one('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)',
  [draft.garden_id, draft.id, draft.version, id(), id(), date, 'Recorded', '', null]);
async function createGarden(document = base) {
  const { id: garden } = await one('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,500,500,$3,$4) returning id',
    [owner, 'Garden', document.beds, { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }]);
  await record(await save(garden, document), baselineDate);
  return garden;
}
async function recordComposters(garden, date, composters) {
  const latest = await one(`select id,version from public.garden_layout_events
    where garden_id=$1 and deleted_at is null and event_date<=$2 order by event_date desc,event_order desc limit 1`, [garden, date]);
  return one('select * from public.save_actual_garden_composters($1,$2,$3,$4,$5,$6,$7)',
    [garden, latest?.id ?? null, latest?.version ?? null, id(), date, 'Update composters', JSON.stringify(composters)]);
}

const review = async draft => (await one('select public.review_garden_draft_activities($1,$2,$3,$4) as info',
  [draft.garden_id, draft.id, draft.version, today])).info;
const schedule = async (draft, info, rows, request = id()) => (await db.query(
  'select * from public.schedule_garden_draft_activities($1,$2,$3,$4,$5,$6,$7,$8)',
  [draft.garden_id, draft.id, draft.version, today, info.baseId, info.baseVersion, request, rows])).rows;
const work = (activityType, plannedDate = plantingDate, scope = {}) => ({ activityType, plannedDate, title: activityType, bedId: bed.id, ...scope });
const areaScope = { areaId: cropArea.id };
const done = (task, date, request = id()) => one('select * from public.complete_garden_draft_activity($1,$2,$3,$4,$5,$6,true)',
  [task.garden_id, task.id, task.version, request, date, 'Finished']);
const scene = async task => (await one('select display_snapshot from public.garden_layout_events where id=$1',
  [task.completion_event_id])).display_snapshot;
const completeSeedbed = (task, date, actual, request = id()) => one('select * from public.complete_garden_seedbed_task($1,$2,$3,$4,$5,$6,true,$7)',
  [task.garden_id, task.id, task.version, request, date, '', [{ actual, lost: 0, discarded: 0 }]]);

test('unscheduled draft recording rejects future dates in the supplied time zone', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const args = [garden, draft.id, draft.version, id(), id(), 'Recorded', '', null, 'Pacific/Auckland'];
  const recordOn = offset => one(`select * from public.record_garden_draft(
    $1,$2,$3,$4,$5,(now() at time zone $9)::date + $10::int,$6,$7,$8,$9)`, [...args, offset]);
  await assert.rejects(recordOn(1), { code: 'P4522' });
  assert.equal(await one('select id from public.garden_layout_events where id=$1', [args[3]]), undefined);
  const event = await recordOn(0);
  assert.equal(event.id, args[3]);
  assert.deepEqual(await recordOn(0), event);
});

before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated;
    insert into auth.users(id,email,email_confirmed_at) values ('${owner}','owner@example.test',now()),('${editor}','editor@example.test',now()),('${outsider}','outsider@example.test',now());`);
  await installStorageFixture(db);
  for (const file of (await readdir('supabase/migrations')).filter(name => name.endsWith('.sql')).sort()) {
    const sql = await readFile('supabase/migrations/' + file, 'utf8');
    await db.exec(file.includes('021_') ? `do $migration$ begin
      ${sql.replace(/^begin;\s*/, '').replace(/\s*commit;\s*$/, '')}
      end; $migration$;` : sql);
  }
  await user(owner);
});
after(() => db.close());

test('closing a draft requires completed work and preserves the draft and activity records', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const setClosed = (current, closed) => one('select * from public.set_garden_draft_closed($1,$2,$3,$4)',
    [garden, current.id, current.updated_at, closed]);
  await assert.rejects(setClosed(draft, true), { code: 'P4523' });
  const [first, second, cancelled] = await schedule(draft, await review(draft), [
    work('care'), work('harvest'), work('other'),
  ]);
  const completed = await done(first, plantingDate);
  await one('select * from public.revise_garden_draft_task($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true)',
    [garden, cancelled.id, cancelled.version, id(), plantingDate, cancelled.title, '', cancelled.activity_type, '', '[]']);
  await assert.rejects(setClosed(draft, true), { code: 'P4523' });
  await done(second, plantingDate);

  await user(outsider);
  try {
    await assert.rejects(setClosed(draft, true), { code: '42501' });
  } finally { await user(owner); }

  const closed = await setClosed(draft, true);
  assert.ok(closed.closed_at);
  assert.equal(closed.version, draft.version);
  assert.deepEqual(closed.document, draft.document);
  assert.deepEqual(await setClosed(draft, true), closed);
  assert.deepEqual(await one('select * from public.garden_tasks where id=$1', [first.id]), completed);
  await assert.rejects(review(draft), { code: 'P4524' });
  await assert.rejects(save(garden, base, draft.id, draft.version), { code: 'P4524' });

  const reopened = await setClosed(closed, false);
  assert.equal(reopened.closed_at, null);
  assert.equal(reopened.version, draft.version);
  await assert.rejects(setClosed(draft, true), { code: '40001' });
  await review(reopened);
  assert.equal(Number((await save(garden, base, reopened.id, reopened.version)).version), Number(draft.version) + 1);
});

test('mulch estimate settings preserve legacy and unified plans and respect catalogue permissions', async () => {
  const presets = (await db.query("select name, estimate_mode, default_depth_cm from public.mulch_types where estimate_mode is not null order by name")).rows;
  assert.deepEqual(presets.map(row => [row.name, row.estimate_mode, row.default_depth_cm === null ? null : Number(row.default_depth_cm)]), [
    ['cartone', 'sheet', null], ['compost', 'bulk', 3], ['corteccia', 'bulk', 8],
    ['fieno', 'bulk', 5], ['leaves', 'bulk', 5], ['paglia', 'bulk', 5], ["sfalci d'erba", 'bulk', 0.5], ['telo sintetico', 'sheet', null],
  ]);
  assert.equal((await db.query("update public.mulch_types set default_depth_cm=7 where name='paglia'")).affectedRows, 0);
  await db.exec('reset role');
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [owner]);
  await user(owner);
  try {
    await assert.rejects(db.query("update public.mulch_types set default_depth_cm=5 where name='cartone'"), { code: '23514' });
    const updated = await one("update public.mulch_types set default_depth_cm=7 where name='paglia' returning default_depth_cm");
    assert.equal(Number(updated.default_depth_cm), 7);
  } finally {
    await db.exec('reset role');
    await db.query("update public.mulch_types set default_depth_cm=5 where name='paglia'");
    await db.query('delete from public.catalogue_administrators where user_id=$1', [owner]);
    await user(owner);
  }

  const garden = await createGarden();
  const [layer] = layers;
  const bulk = { ...layer.material, estimateMode: 'bulk', defaultDepthCm: 5 };
  const sheet = { ...layer.material, estimateMode: 'sheet' };
  const configured = [{ ...layer, material: bulk, depthCm: 2.5, weightPerUnit: 61 }, { id: 'cardboard', material: sheet, weightPerUnit: 0.5 }];
  const document = layout([{ ...cropArea, mulch: configured }]);
  const draft = await save(garden, document);
  assert.deepEqual(draft.document.beds[0].areaPlan.areas[0].mulch, configured);
  assert.deepEqual((await record(draft, mulchDate)).display_snapshot.beds[0].areaPlan.areas[0].mulch, configured);

  const legacy = (mulch) => [{ ...bed, mulchPlan: { version: 1, areas: [
    { id: 'legacy-cover', name: 'Old cover', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100, layers: mulch },
  ] } }];
  for (const valid of [layers, configured]) {
    assert.equal((await one('select public.myco_valid_mulch_plans($1) as valid', [JSON.stringify(legacy(valid))])).valid, true);
  }
  for (const bad of [
    { ...layer, depthCm: '2' }, { ...layer, depthCm: 0 }, { ...layer, depthCm: -1 }, { ...layer, depthCm: null },
    { ...layer, material: sheet, depthCm: 2 }, { ...layer, material: { ...sheet, defaultDepthCm: 5 } },
    { ...layer, material: { ...layer.material, name: 'cartone' }, depthCm: 2 },
    { ...layer, material: { ...bulk, defaultDepthCm: '5' } },
    { ...layer, material: { ...bulk, estimateMode: 'other' } },
    { ...layer, material: { ...bulk, categoryCode: 'living' } },
  ]) {
    assert.equal((await one('select public.myco_valid_mulch_plans($1) as valid', [JSON.stringify(legacy([bad]))])).valid, false);
    await assert.rejects(save(garden, layout([{ ...cropArea, mulch: [bad] }])), { code: '22023' });
  }
});

test('composter geometry is validated, recorded in Actual State, and preserved during bed work', async () => {
  const garden = await createGarden();
  const bin = { id: id(), name: 'Rear composter', shape: 'cylinder', radiusCm: 27.5, heightCm: 70, xCm: 250, yCm: 0 };
  const document = { ...base, composters: [bin] };
  for (const invalid of [
    { ...bin, xCm: 245 }, { ...bin, xCm: -57 }, { ...bin, radiusCm: 28 }, { ...bin, heightCm: 0 },
    { ...bin, id: bed.id }, { ...bin, areaPlan: {} },
  ]) await assert.rejects(save(garden, { ...base, composters: [invalid] }), { code: '22023' });
  await assert.rejects(save(garden, { ...base, composters: [bin, { ...bin, id: id() }] }), { code: '22023' });
  await assert.rejects(save(garden, { ...base, composters: [bin, { ...bin, xCm: 350 }] }), { code: '22023' });
  const outside = { ...bin, xCm: -55, yCm: -20 };
  assert.deepEqual((await save(garden, { ...base, composters: [outside] })).document.composters, [outside]);
  await assert.rejects(save(garden, { ...base, composters: [outside, { ...outside, id: id(), xCm: -60 }] }), { code: '22023' });

  const draft = await save(garden, document);
  assert.deepEqual(draft.document.composters, [bin]);
  const info = await review(draft);
  assert.deepEqual(info.proposals, []);
  assert.deepEqual((await recordComposters(garden, plantingDate, [bin])).display_snapshot.composters, [bin]);

  const movedBed = { ...bed, yCm: 100 };
  const future = await save(garden, { ...base, beds: [movedBed], composters: [{ ...bin, xCm: 500 }] }, draft.id, draft.version);
  const bedRecord = await one('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [garden, future.id, future.version, id(), id(), mulchDate, 'Bed only', '', bed.id]);
  assert.deepEqual(bedRecord.display_snapshot.composters, [bin]);
  assert.deepEqual(bedRecord.display_snapshot.beds, [movedBed]);
  const altered = { ...bedRecord.display_snapshot, composters: [] };
  await assert.rejects(db.query('select * from public.save_garden_history_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [garden, bedRecord.id, bedRecord.version, id(), mulchDate, 'Bed only', '', altered, 'bed', bed.id]), { code: '22023' });
  assert.deepEqual((await record(future, today)).display_snapshot.composters, [bin]);
});

test('composter moves stay in layout history and out of subscribed activities', async () => {
  const garden = await createGarden();
  const bin = { id: id(), name: 'Rear bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
  const added = await recordComposters(garden, plantingDate, [bin]);
  assert.equal(added.layout_only, false);
  const movedBin = { ...bin, xCm: 300 };
  const args = [garden, added.id, added.version, id(), plantingDate, 'Composter moved · Rear bin', JSON.stringify([movedBin]), ''];
  const write = args => one('select * from public.save_actual_garden_composters($1,$2,$3,$4,$5,$6,$7,$8)', args);
  const moved = await write(args);
  assert.equal(moved.layout_only, true);
  assert.deepEqual(moved.display_snapshot.composters, [movedBin]);
  assert.deepEqual(await write(args), moved);
  assert.deepEqual(await one('select layout_only from public.garden_work_events where id=$1', [moved.id]), { layout_only: true });

  const notes = 'Side length · 50 cm → 60 cm';
  const edited = await write([garden, moved.id, moved.version, id(), plantingDate, 'Composter edited · Rear bin',
    JSON.stringify([{ ...movedBin, sideCm: 60 }]), notes]);
  assert.equal(edited.layout_only, false);
  assert.equal(edited.notes, notes);
  assert.equal(edited.display_snapshot.composters[0].xCm, 300);
  const { subscription } = await one(
    "select public.manage_garden_calendar_subscription($1,'save',null,array['completed'],array['other']) as subscription", [garden],
  );
  await db.exec('reset role; set role service_role;');
  try {
    const { feed } = await one('select public.read_garden_calendar_subscription($1) as feed', [subscription.id]);
    assert.ok(feed.events.some(event => event.id === 'event-' + added.id));
    assert.ok(feed.events.some(event => event.id === 'event-' + edited.id));
    assert.ok(feed.events.every(event => event.id !== 'event-' + moved.id));
  } finally { await user(owner); }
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
    one('select * from public.record_garden_composter_fill($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [gardenId, bin.id, layout.id, layout.version, expected, request, percent, day, 'UTC']);
  const readings = async () => (await db.query('select id,percent from public.garden_composter_readings where garden_id=$1 order by reading_order', [garden])).rows;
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
    await assert.rejects(db.query('update public.garden_composter_readings set percent=100 where id=$1', [first.id]), { code: '42501' });
    await user(outsider);
    assert.deepEqual(await readings(), []);
    await assert.rejects(fill(80, previous.id), { code: '42501' });
  } finally { await user(owner); }
  assert.deepEqual(await fill(20, null, first.id), first);
  assert.deepEqual((await readings()).map(row => row.percent), [20, 40, 60, 80, 100, 0]);
  assert.deepEqual(await one('select version from public.gardens where id=$1', [garden]), before);
  assert.deepEqual(await one('select version,document from public.garden_drafts where id=$1', [draft.id]),
    { version: draft.version, document: draft.document });
  assert.deepEqual(await one('select version,display_snapshot from public.garden_layout_events where id=$1', [event.id]),
    { version: event.version, display_snapshot: event.display_snapshot });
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
  assert.deepEqual(info.proposals.map(row => [row.type, row.bedId, row.areaId]),
    [['layout', bed.id, cropArea.id], ['planting', bed.id, cropArea.id], ['mulch', bed.id, cropArea.id]]);
  const rows = [work('layout', '2026-03-02', areaScope), work('planting', plantingDate, areaScope),
    work('mulch', mulchDate, areaScope), work('care', mulchDate, areaScope)];
  const request = id();
  const [prepare, plant, mulch, care] = await schedule(draft, info, rows, request);
  assert.equal(plant.area_number, 2);
  assert.equal(plant.area_id, cropArea.id);
  assert.deepEqual((await schedule(draft, info, rows, request)).map(task => task.id), [prepare.id, plant.id, mulch.id, care.id]);
  await assert.rejects(schedule(draft, info, rows), { code: 'P4513' });
  assert.equal((await review(draft)).related.length, 4);
  await assert.rejects(done(plant, plantingDate), { code: 'P4510' });
  await assert.rejects(db.query('select * from public.complete_garden_draft_task($1,$2,1,$3,$4,$5,true)',
    [garden, plant.id, id(), plantingDate, '']), { code: '22023' });
  const corrected = await save(garden, layout([neighbour]), draft.id, draft.version);
  await assert.rejects(schedule(draft, info, [work('other')]), { code: '40001' });
  await db.query('select public.delete_garden_draft($1,$2,$3)', [garden, draft.id, corrected.version]);
  const area = (document, areaId) => document.beds[0].areaPlan.areas.find(area => area.id === areaId);
  const prepared = await scene(await done(prepare, '2026-03-02'));
  assert.equal(area(prepared, cropArea.id).kind, 'unplanted');
  assert.deepEqual(area(prepared, cropArea.id).mulch, []);
  assert.ok((await save(garden, prepared)).document.beds[0].areaPlan.areas.some(area => area.prepared));
  const plantRequest = id();
  const plantedTask = await done(plant, plantingDate, plantRequest);
  assert.equal((await done(plant, plantingDate, plantRequest)).completion_event_id, plantedTask.completion_event_id);
  const planted = await scene(plantedTask);
  assert.deepEqual(area(planted, cropArea.id).pattern, cropArea.pattern);
  assert.deepEqual(area(planted, cropArea.id).mulch, []);
  const mulched = await scene(await done(mulch, mulchDate));
  assert.deepEqual(area(mulched, cropArea.id).mulch, layers);
  assert.deepEqual(area(mulched, neighbour.id), neighbour);
  const logged = await done(care, plantingDate);
  assert.equal(logged.status, 'completed');
  assert.equal(logged.completion_event_id, null);
  const { subscription } = await one(
    "select public.manage_garden_calendar_subscription($1,'save',null,array['completed'],array['care','other']) as subscription", [garden],
  );
  await db.exec('reset role; set role service_role;');
  try {
    const { feed } = await one('select public.read_garden_calendar_subscription($1) as feed', [subscription.id]);
    assert.ok(feed.events.some(event => event.id.startsWith('event-') && event.title === 'Recorded'));
    assert.ok(feed.events.some(event => event.id === 'task-' + logged.id && event.day === plantingDate));
  } finally {
    await user(owner);
  }

});

test('layout swaps are grouped, batches are atomic, and late completion protects later snapshots', async () => {
  const original = layout([cropArea, neighbour]);
  const garden = await createGarden(original);
  const draft = await save(garden, layout([{ ...cropArea, xCm: 125 }, { ...neighbour, xCm: 0 }]));
  const info = await review(draft);
  assert.deepEqual(info.proposals.map(row => [row.type, row.bedId, row.areaId]), [['layout', bed.id, undefined]]);
  await assert.rejects(schedule(draft, info, [work('care'), work('layout', plantingDate, areaScope)]), { code: 'P4511' });
  assert.equal(Number((await one('select count(*) from public.garden_tasks where garden_id=$1', [garden])).count), 0);
  const [swap] = await schedule(draft, info, [work('layout')]);
  await record(await save(garden, original), mulchDate);
  await assert.rejects(done(swap, plantingDate), { code: 'P4512' });
  await assert.rejects(schedule(draft, info, [work('other')]), { code: '40001' });
  assert.equal((await one('select status from public.garden_tasks where id=$1', [swap.id])).status, 'planned');
  const moved = await scene(await done(swap, mulchDate));
  assert.equal(moved.beds[0].areaPlan.areas[0].xCm, 125);
});

test('the seedbed ledger and scoped transplant advance together', async () => {
  const garden = await createGarden(layout([{ ...cropArea, kind: 'unplanted', prepared: true, pattern: undefined, mulch: [] }, neighbour]));
  const plant = cropArea.pattern.plant;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const draft = await save(garden, layout([cropArea, neighbour], { seedbed: {
    links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [],
  } }));
  const info = await review(draft);
  const [sow, transplant] = await schedule(draft, info, [
    work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: [{ plant, planned: 4, buffer: 0, sources: [source] }] }),
    work('transplant', plantingDate, { ...areaScope, seedbedPlan: [{ plant, planned: 4, buffer: 0, sources: [source] }] }),
  ]);
  await assert.rejects(completeSeedbed(transplant, plantingDate, 4), { code: 'P4501' });
  assert.equal((await one('select status from public.garden_tasks where id=$1', [transplant.id])).status, 'planned');
  assert.equal((await completeSeedbed(sow, '2026-03-02', 4)).completion_event_id, null);
  const transplanted = await completeSeedbed(transplant, plantingDate, 3);
  const areas = (await scene(transplanted)).beds[0].areaPlan.areas;
  assert.equal(areas[0].kind, 'rows');
  assert.deepEqual(areas[0].mulch, []);
  assert.deepEqual(areas[1], neighbour);
  const event = await one('select changes from public.garden_seedbed_events where task_id=$1', [transplant.id]);
  assert.equal(event.changes[0].transplanted, 3);
});

test('saving crop removal in a draft preserves scheduled work and the recorded seedbed ledger', async () => {
  const { pattern, rowCount, rowSpacingCm, rowDirection, ...bounds } = cropArea;
  const cleared = { ...bounds, kind: 'unplanted', prepared: true, mulch: [] };
  const garden = await createGarden(layout([cleared, neighbour]));
  const plant = pattern.plant;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const draft = await save(garden, layout([cropArea, neighbour], {
    seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [{ plant, seeds: 2 }] },
  }));
  const info = await review(draft);
  const [sowing, transplant] = await schedule(draft, info, [
    work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: [{ plant, planned: 6, buffer: 2, sources: [source] }] }),
    work('transplant', plantingDate, { ...areaScope, seedbedPlan: [{ plant, planned: 4, buffer: 0, sources: [source] }] }),
  ]);
  await completeSeedbed(sowing, '2026-03-02', 6);
  const readTask = task => one('select status,version,seedbed_plan,planned_snapshot from public.garden_tasks where id=$1', [task.id]);
  const readStock = () => one('select changes from public.garden_seedbed_events where task_id=$1', [sowing.id]);
  const tasksBefore = await Promise.all([readTask(sowing), readTask(transplant)]);
  const stockBefore = await readStock();
  const expected = layout([{ ...cleared, mulch: layers }, neighbour], { seedbed: { links: [], manual: [] } });
  const updated = await save(garden, expected, draft.id, draft.version);
  await assert.rejects(save(garden, draft.document, draft.id, draft.version), { code: '40001' });
  assert.deepEqual(updated.document, expected);
  assert.equal((await one('select version from public.garden_drafts where id=$1', [draft.id])).version, 2);
  assert.deepEqual((await review(updated)).proposals.map(proposal => proposal.type), ['mulch']);
  assert.deepEqual(await Promise.all([readTask(sowing), readTask(transplant)]), tasksBefore);
  assert.deepEqual(await readStock(), stockBefore);
  assert.equal(stockBefore.changes[0].sown, 6);
});

test('cancelling scheduled sowing or transplanting leaves the other activity scheduled', async () => {
  const garden = await createGarden(layout([neighbour]));
  const plant = cropArea.pattern.plant;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 2, count: 4 };
  const draft = await save(garden, layout([neighbour, cropArea], {
    seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [] },
  }));
  const lines = [{ plant, planned: 4, buffer: 0, sources: [source] }];
  const sowingWork = work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: lines });
  const info = await review(draft);
  const [sowing, transplant] = await schedule(draft, info, [
    sowingWork, work('transplant', plantingDate, { ...areaScope, seedbedPlan: lines }),
  ]);
  const cancel = task => one('select * from public.revise_garden_draft_task($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true)',
    [garden, task.id, task.version, id(), task.planned_date, task.title, task.notes, task.activity_type, '', []]);
  const scheduledIds = async () => (await review(draft)).related.filter(task => task.status === 'planned').map(task => task.id);

  assert.equal((await cancel(sowing)).status, 'cancelled');
  assert.deepEqual(await scheduledIds(), [transplant.id]);
  const [replacementSowing] = await schedule(draft, await review(draft), [sowingWork]);
  assert.equal((await cancel(transplant)).status, 'cancelled');
  assert.deepEqual(await scheduledIds(), [replacementSowing.id]);
  assert.deepEqual((await one('select document from public.garden_drafts where id=$1', [draft.id])).document, draft.document);
});

test('unplan releases just the matching draft activity and permits rescheduling it', async () => {
  const garden = await createGarden(layout([neighbour]));
  const plant = cropArea.pattern.plant;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 2, count: 4 };
  const draft = await save(garden, layout([neighbour, cropArea], {
    seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [] },
  }));
  const lines = [{ plant, planned: 4, buffer: 0, sources: [source] }];
  const sowingWork = work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: lines });
  const transplantWork = work('transplant', plantingDate, { ...areaScope, seedbedPlan: lines });
  const [sowing, transplant] = await schedule(draft, await review(draft), [sowingWork, transplantWork]);
  const unplan = (task, draftVersion = draft.version, taskVersion = task.version, draftId = draft.id) =>
    db.query('select public.unplan_garden_draft_activity($1,$2,$3,$4,$5)', [garden, draftId, draftVersion, task.id, taskVersion]);
  const otherDraft = await save(garden, draft.document);
  await assert.rejects(unplan(transplant, otherDraft.version, transplant.version, otherDraft.id), { code: '42501' });
  await assert.rejects(unplan(transplant, draft.version + 1), { code: '40001' });
  await assert.rejects(unplan(transplant, draft.version, transplant.version + 1), { code: '40001' });
  await user(outsider);
  await assert.rejects(unplan(transplant), { code: '42501' });
  await user(owner);

  await unplan(transplant);
  await unplan(transplant);
  assert.equal(await one('select id from public.garden_tasks where id=$1', [transplant.id]), undefined);
  assert.deepEqual((await review(draft)).related.map(task => task.id), [sowing.id]);
  assert.deepEqual((await one('select document,version from public.garden_drafts where id=$1', [draft.id])),
    { document: draft.document, version: draft.version });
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
  const draft = await save(garden, layout([cropArea], {
    seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id }], manual: [{ plant, seeds: 2 }] },
  }));
  const updated = await save(garden, layout([], { seedbed: { links: [], manual: [{ plant, seeds: 6 }] } }), draft.id, draft.version);
  assert.deepEqual(updated.document.beds[0].areaPlan.areas, []);
  const info = await review(updated);
  assert.equal(info.proposals.some(proposal => proposal.areaId === cropArea.id), false);
  const lines = [{ plant, planned: 6, buffer: 6, sources: [] }];
  const [sowing] = await schedule(updated, info, [work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedPlan: lines })]);
  assert.deepEqual(sowing.seedbed_plan, lines);
  assert.equal(sowing.status, 'planned');
});

test('a saved transplant-only link still accepts independent transplant work', async () => {
  const garden = await createGarden();
  const plant = cropArea.pattern.plant;
  const link = { bedId: bed.id, areaId: cropArea.id, cropKey: plant.id };
  const draft = await save(garden, layout([cropArea], { seedbed: { links: [link], manual: [{ plant, seeds: 3 }] } }));
  const updated = await save(garden, layout([cropArea], {
    seedbed: { links: [{ ...link, transplantOnly: true }], manual: [] },
  }), draft.id, draft.version);
  assert.deepEqual(updated.document.seedbed, { links: [{ ...link, transplantOnly: true }], manual: [] });
  const lines = [{ plant, planned: 4, buffer: 0, sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 }] }];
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
  const revise = (version, cancel) => one('select * from public.revise_garden_draft_task($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
    [garden, task.id, version, id(), mulchDate, task.title, '', task.activity_type, '', [], cancel]);
  const revised = await revise(task.version, false);
  assert.equal(revised.planned_date.toISOString().slice(0, 10), mulchDate);
  assert.equal((await revise(revised.version, true)).status, 'cancelled');
  await user(owner);
});

test('resizing an area clears incompatible planting as an explicit preparation step', async () => {
  const established = { ...cropArea, pattern: { ...cropArea.pattern, plant: {
    ...cropArea.pattern.plant, borderDistanceCm: 40,
  } }, rowCount: 1 };
  const resized = { ...cropArea, widthCm: 60, rowCount: 1 };
  const garden = await createGarden(layout([established, neighbour]));
  const draft = await save(garden, layout([resized, neighbour]));
  const info = await review(draft);
  assert.deepEqual(info.proposals.map(row => row.type), ['layout', 'planting']);
  assert.equal(info.proposals[0].changes[0].facet, 'prepare-area');
  const [prepare, plant] = await schedule(draft, info, [work('layout', '2026-03-02', areaScope),
    work('planting', plantingDate, areaScope)]);
  const prepared = (await scene(await done(prepare, '2026-03-02'))).beds[0].areaPlan.areas[0];
  assert.equal(prepared.kind, 'unplanted');
  assert.equal(prepared.widthCm, 60);
  assert.deepEqual(prepared.mulch, layers);
  const planted = (await scene(await done(plant, plantingDate))).beds[0].areaPlan.areas[0];
  assert.equal(planted.kind, 'rows');
  assert.equal(planted.widthCm, 60);
  assert.equal(planted.prepared, undefined);
});

const greenArea = {
  id: cropArea.id, name: '', kind: 'broadcast', purpose: 'green_manure', xCm: cropArea.xCm, yCm: cropArea.yCm,
  widthCm: cropArea.widthCm, lengthCm: cropArea.lengthCm, density: 12, densityUnit: 'g_m2', mulch: layers,
  sowing: { kind: 'mixture', mixture: { id: 'cover-mix', name: 'Spring cover', notes: '', version: 1,
    components: [{ plant: cropArea.pattern.plant, percentage: 100 }] } },
};
const cutRow = (profile = 'spring', sowingId) => ({
  ...work('mulch', '2026-03-08', areaScope), title: 'Cut green manure for mulch',
  greenManureCut: { profile, sowingId, nextCropDate: '2026-03-09' },
});
const greenSowingRow = { ...work('planting', plantingDate, areaScope), greenManureSowing: true };
const unplan = (draft, task) => db.query('select public.unplan_garden_draft_activity($1,$2,$3,$4,$5)',
  [draft.garden_id, draft.id, draft.version, task.id, task.version]);
const reviseGreenTask = (task, date, cancel = false) => one('select * from public.revise_garden_draft_task($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
  [task.garden_id, task.id, task.version, id(), date, task.title, '', task.activity_type, '', [], cancel]);

test('a linked green manure cut records the current area as mulch once and preserves its other layers', async () => {
  const garden = await createGarden(layout([cropArea, neighbour]));
  const draft = await save(garden, layout([greenArea, neighbour]));
  const info = await review(draft);
  assert.equal(info.greenManurePlanning, true);
  const request = id();
  await db.exec('reset role');
  await db.query("update public.mulch_types set estimate_mode='bulk', default_depth_cm=2 where name='Green manure cuttings'");
  await user(owner);
  const [sowing, cut] = await schedule(draft, info, [greenSowingRow, cutRow()], request);
  assert.equal(cut.green_manure_cut.sowingId, sowing.id);
  assert.equal(cut.green_manure_cut.material.defaultDepthCm, 2);
  await db.exec('reset role');
  await db.query("update public.mulch_types set estimate_mode=null, default_depth_cm=null where name='Green manure cuttings'");
  await user(owner);
  assert.deepEqual((await schedule(draft, info, [greenSowingRow, cutRow()], request)).map(task => task.id), [sowing.id, cut.id]);
  await assert.rejects(schedule(draft, info, [cutRow('spring', sowing.id)]), { code: 'P4513' });
  await assert.rejects(done(cut, '2026-03-08'), { code: 'P4515' });
  await assert.rejects(unplan(draft, sowing), { code: 'P4516' });
  await assert.rejects(reviseGreenTask(sowing, plantingDate, true), { code: 'P4516' });
  await assert.rejects(reviseGreenTask(cut, '2026-03-02'), { code: 'P4519' });
  await done(sowing, '2026-03-04');
  assert.equal((await review(draft)).related.find(task => task.id === sowing.id).completedDate, '2026-03-04');
  await assert.rejects(done(cut, plantingDate), { code: 'P4512' });

  const additionalLayer = { id: 'leaves-layer', material: { id: 'leaves', name: 'Leaves', version: 1, notes: '' } };
  const mulchingDraft = await save(garden, layout([{ ...greenArea, mulch: [...layers, additionalLayer] }, neighbour]));
  const [mulch] = await schedule(mulchingDraft, await review(mulchingDraft), [work('mulch', mulchDate, areaScope)]);
  await done(mulch, mulchDate);

  const completionRequest = id();
  const completed = await done(cut, '2026-03-08', completionRequest);
  assert.equal((await done(cut, '2026-03-08', completionRequest)).completion_event_id, completed.completion_event_id);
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
  assert.equal((await review(draft)).related.find(task => task.id === cut.id).status, 'completed');
});

test('green manure cutting can be unplanned and scheduled again for its recorded sowing', async () => {
  const garden = await createGarden(layout([cropArea]));
  const draft = await save(garden, layout([greenArea]));
  const info = await review(draft);
  await assert.rejects(schedule(draft, info, [greenSowingRow, { ...cutRow(), plannedDate: '2026-03-02' }]), { code: 'P4519' });
  assert.equal((await review(draft)).related.length, 0);
  const [sowing, firstCut] = await schedule(draft, info, [greenSowingRow, cutRow('autumn')]);
  await done(sowing, plantingDate);
  await unplan(draft, firstCut);
  const fresh = await review(draft);
  assert.equal(fresh.related.find(task => task.id === sowing.id).status, 'completed');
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
  assert.equal((await one('select status,completion_event_id from public.garden_tasks where id=$1', [cut.id])).completion_event_id, null);
  assert.equal((await review(draft)).related.find(task => task.id === cut.id).status, 'planned');
});
