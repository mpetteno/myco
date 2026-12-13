import { installStorageFixture } from './storage-fixture.mjs';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { bed, patternArea, patternPlan } from '../planting/pattern-fixtures.mjs';

const db = new PGlite();
const [owner, editor, outsider] = Array.from({ length: 3 }, () => crypto.randomUUID());
const dimensions = { widthCm: 200, lengthCm: 300 };
const cropArea = patternArea('single');
const gardenDocument = { name: 'Spring garden', dimensions, beds: [{ ...bed, areaPlan: patternPlan(cropArea) }] };
let garden, other, task, otherTask;

const row = async (sql, params) => (await db.query(sql, params)).rows[0];
async function asUser(id) {
  await db.exec('reset role; set role authenticated;');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
const save = (version, document, requestId = crypto.randomUUID(), gardenId = garden) =>
  row('select * from public.save_garden_seedbed($1,$2,$3,$4)', [gardenId, version, requestId, document]);
const read = () => row('select document,version from public.garden_seedbeds where garden_id=$1', [garden]);
const rectangle = { id: 'tray', name: 'Tray', xCm: 0, yCm: 0, widthCm: 50, lengthCm: 50 };
const seedbed = (plan, seeds = 30) => ({ dimensions, areas: [{ ...rectangle, sowing: {
  seeds, destination: { taskId: plan.id, taskVersion: plan.version, bedId: bed.id, areaId: cropArea.id, plant: { ...cropArea.pattern.plant },
    count: 12, planTitle: plan.title, bedName: bed.name, areaNumber: 1 },
} }] });

before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    insert into auth.users values ('${owner}','owner@example.test',now(),'{}'),
      ('${editor}','editor@example.test',now(),'{}'), ('${outsider}','outsider@example.test',now(),'{}');`);
  const directory = new URL('../../supabase/migrations/', import.meta.url);
  await installStorageFixture(db);
  for (const file of (await readdir(directory)).filter(value => value.endsWith('.sql')).sort()) {
    const sql = await readFile(new URL(file, directory), 'utf8');
    await db.exec(file.includes('021_') ? `do $migration$ begin
      ${sql.replace(/^begin;\s*/, '').replace(/\s*commit;\s*$/, '')}
      end; $migration$;` : sql);
  }
  await asUser(owner);
  const createGarden = () => row('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,200,300,$3,$4) returning id',
    [owner, gardenDocument.name, gardenDocument.beds, { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }]);
  garden = (await createGarden()).id;
  other = (await createGarden()).id;
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  const plan = gardenId => row(`select * from public.plan_garden_draft(
    $1,null,1,$2,null,$3,null,'planting','2027-04-10','Tomato planting','','','[]')`, [gardenId, crypto.randomUUID(), crypto.randomUUID()]);
  task = await plan(garden);
  otherTask = await plan(other);
});
after(() => db.close());

test('seedbeds share the garden access rules and retry saves without incrementing the revision', async () => {
  await asUser(owner);
  const request = crypto.randomUUID();
  const original = seedbed(task);
  assert.equal((await save(null, original, request)).version, 1);
  assert.equal((await save(null, original, request)).version, 1);
  await assert.rejects(save(1, seedbed(task, 31), request), { code: '22023' });
  await asUser(editor);
  assert.deepEqual((await read()).document, original);
  assert.equal((await save(1, seedbed(task, 31))).version, 2);
  await assert.rejects(save(1, original), { code: '40001' });
  await assert.rejects(db.query('update public.garden_seedbeds set document=$1', [original]), { code: '42501' });
  await asUser(outsider);
  assert.equal(await read(), undefined);
  await assert.rejects(save(2, original), { code: '42501' });
  await db.exec('reset role; set role anon;');
  await assert.rejects(read(), { code: '42501' });
  await assert.rejects(save(2, original), { code: '42501' });
});

test('server rejects cross-garden links, wrong crops, overlapping areas, and fractional counts', async () => {
  await asUser(owner);
  await assert.rejects(save(2, seedbed(otherTask)), { code: 'P0001' });
  const wrongCrop = seedbed(task);
  wrongCrop.areas[0].sowing.destination.plant.id = 'other-crop';
  await assert.rejects(save(2, wrongCrop), { code: '22023' });
  await assert.rejects(save(2, seedbed(task, 12.5)), { code: '22023' });
  const overlap = seedbed(task);
  overlap.areas.push({ ...rectangle, id: 'overlapping-area' });
  await assert.rejects(save(2, overlap), { code: '22023' });
  assert.equal((await read()).document.areas[0].sowing.seeds, 31);
});

test('cancellation preserves existing sowings but prevents linking a new area to the plan', async () => {
  await asUser(owner);
  await row(`select * from public.revise_garden_draft_task(
    $1,$2,1,$3,'2027-04-10','Tomato planting','','planting','','[]',true)`, [garden, task.id, crypto.randomUUID()]);
  const stored = await read();
  const newArea = { ...stored.document.areas[0], id: 'tray-2', xCm: 50 };
  await assert.rejects(save(stored.version, { ...stored.document, areas: [...stored.document.areas, newArea] }), { code: 'P0001' });
  assert.equal((await save(stored.version, seedbed(task, 35))).document.areas[0].sowing.seeds, 35);
});

test('draft seedbeds persist with garden permissions and stay out of scheduled and recorded layouts', async () => {
  const id = crypto.randomUUID();
  const link = { bedId: bed.id, areaId: cropArea.id, cropKey: cropArea.pattern.plant.id };
  const plant = { id: link.cropKey, name: cropArea.pattern.plant.name, typeVersion: 1 };
  const draftSeedbed = { links: [link], manual: [{ plant, seeds: 4 }] };
  const document = { ...gardenDocument, seedbed: draftSeedbed };
  const saveDraft = (version, next, request = crypto.randomUUID()) => row(
    'select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [garden, id, version, request, 'Draft with sowings', next]);
  const readDraft = () => row('select document,version from public.garden_drafts where id=$1', [id]);
  await asUser(owner);
  assert.deepEqual((await saveDraft(null, document)).document.seedbed, draftSeedbed);
  const duplicateLink = { ...document, seedbed: { ...draftSeedbed, links: [link, link] } };
  await assert.rejects(saveDraft(1, duplicateLink), { code: '22023' });
  const fractionalBuffer = { ...document, seedbed: { ...draftSeedbed, manual: [{ plant, seeds: 1.5 }] } };
  await assert.rejects(saveDraft(1, fractionalBuffer), { code: '22023' });
  await asUser(editor);
  assert.deepEqual((await readDraft()).document.seedbed, draftSeedbed);
  const changed = { ...draftSeedbed, manual: [{ plant, seeds: 6 }] };
  await saveDraft(1, { ...document, seedbed: changed });
  await assert.rejects(saveDraft(1, document), { code: '40001' });
  const oldClientRequest = crypto.randomUUID();
  const preserved = await saveDraft(2, gardenDocument, oldClientRequest);
  assert.deepEqual(preserved.document.seedbed, changed);
  assert.equal((await saveDraft(2, gardenDocument, oldClientRequest)).version, 3);
  const plan = await row(`select * from public.plan_garden_draft(
    $1,$2,3,$3,null,$4,null,'planting','2027-04-10','Draft planting','','','[]')`, [garden, id, crypto.randomUUID(), crypto.randomUUID()]);
  assert.deepEqual(plan.planned_snapshot, gardenDocument);
  const event = await row(`select * from public.record_garden_draft(
    $1,$2,3,$3,$4,current_date,'Recorded draft','',null)`, [garden, id, crypto.randomUUID(), crypto.randomUUID()]);
  assert.deepEqual(event.snapshot, gardenDocument);
  const emptied = { links: [], manual: [] };
  assert.deepEqual((await saveDraft(3, { ...document, seedbed: emptied })).document.seedbed, emptied);
  assert.equal((await read()).document.areas[0].sowing.seeds, 35);
  await asUser(outsider);
  assert.equal(await readDraft(), undefined);
  await assert.rejects(saveDraft(4, document), { code: '42501' });
});

test('recorded seedbed work freezes the draft, deducts actual work, and rejects overdrafts atomically', async () => {
  await asUser(owner);
  const { id: gardenId } = await row('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,200,300,$3,$4) returning id',
    [owner, 'Recorded seedbed', [], { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }]);
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
  const draftId = crypto.randomUUID();
  const cropKey = cropArea.pattern.plant.id;
  const plant = { id: cropKey, name: cropArea.pattern.plant.name, typeVersion: 1 };
  const otherCultivar = { ...plant, cultivarId: 'other', cultivarName: 'Other cultivar', cultivarVersion: 1 };
  const source = { bedId: bed.id, bedName: bed.name, areaId: cropArea.id, areaNumber: 1, count: 12 };
  const document = { ...gardenDocument, seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey }],
    manual: [{ plant, seeds: 4 }, { plant: otherCultivar, seeds: 5 }] } };
  const saveDraft = (version, next) => row('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)',
    [gardenId, draftId, version, crypto.randomUUID(), 'Seedbed and beds', next]);
  await saveDraft(null, document);
  const schedule = (type, date, lines, id = crypto.randomUUID()) => row(`
    select * from public.plan_garden_seedbed_task($1,$2,1,$3,null,$4,$5,$6,$7,$6,'','','[]',$8)
  `, [gardenId, draftId, id, crypto.randomUUID(), type === 'transplant' ? bed.id : null, type, date, JSON.stringify(lines)]);
  const wantSow = [
    { plant, planned: 16, buffer: 4, sources: [source] },
    { plant: otherCultivar, planned: 5, buffer: 5, sources: [] },
  ];
  const wantTransplant = [{ plant, planned: 12, buffer: 0, sources: [source] }];
  const sow = await schedule('seedbed_sowing', '2027-03-01', wantSow);
  const transplant = await schedule('transplant', '2027-03-12', wantTransplant);
  const cancelled = await schedule('seedbed_sowing', '2027-03-08', wantSow);
  await row(`select * from public.revise_garden_draft_task(
    $1,$2,1,$3,'2027-03-08','Cancelled sowing','','seedbed_sowing','','[]',true)`, [gardenId, cancelled.id, crypto.randomUUID()]);
  const items = (actual, lost = 0, discarded = 0) => ({ actual, lost, discarded });
  const complete = (task, date, quantities, request = crypto.randomUUID()) => row(`
    select * from public.complete_garden_seedbed_task($1,$2,1,$3,$4,'',true,$5)
  `, [gardenId, task.id, request, date, JSON.stringify(quantities)]);
  const adjust = (kind, date, count, request = crypto.randomUUID(), crop = cropKey) => row(`
    select * from public.record_garden_seedbed_adjustment($1,$2,$3,$4,$5,$6,'Verified adjustment','')
  `, [gardenId, request, kind, date, crop, count]);
  const history = () => row('select count(*) as count from public.garden_layout_events where garden_id=$1', [gardenId]);
  async function balance(date, cultivar = '') {
    const result = await row(`select coalesce(sum((item->>'sown')::int - (item->>'transplanted')::int
      - (item->>'lost')::int - (item->>'discarded')::int),0) as count
      from public.garden_seedbed_events e cross join lateral jsonb_array_elements(e.changes) item
      where garden_id=$1 and event_date<=$2 and deleted_at is null and item#>>'{plant,id}'=$3
        and coalesce(item#>>'{plant,cultivarId}','')=$4`, [gardenId, date, cropKey, cultivar]);
    return result.count;
  }
  await assert.rejects(complete(transplant, '2027-03-12', [items(10)]), { code: 'P4501' });
  assert.equal((await history()).count, 0);
  assert.equal((await row('select status from public.garden_tasks where id=$1', [transplant.id])).status, 'planned');
  await assert.rejects(complete(cancelled, '2027-03-08', [items(16), items(5)]), { code: '40001' });
  await assert.rejects(row(`select * from public.complete_garden_draft_task(
    $1,$2,1,$3,'2027-03-01','',true)`, [gardenId, sow.id, crypto.randomUUID()]), { code: 'P4502' });
  await saveDraft(1, { ...document, seedbed: { links: [], manual: [] } });
  const sowRequest = crypto.randomUUID();
  assert.equal((await complete(sow, '2027-03-01', [items(16), items(5)], sowRequest)).completion_event_id, null);
  assert.equal((await complete(sow, '2027-03-01', [items(16), items(5)], sowRequest)).version, 2);
  assert.equal((await history()).count, 0);
  assert.equal(await balance('2027-02-28'), 0);
  assert.equal(await balance('2027-03-01'), 16);

  await asUser(editor);
  const transplantRequest = crypto.randomUUID();
  const completed = await complete(transplant, '2027-03-12', [items(10, 1)], transplantRequest);
  assert.equal((await complete(transplant, '2027-03-12', [items(10, 1)], transplantRequest)).completion_event_id, completed.completion_event_id);
  assert.equal((await history()).count, 1);
  const lossRequest = crypto.randomUUID();
  const loss = await adjust('loss', '2027-03-14', 1, lossRequest);
  assert.equal((await adjust('loss', '2027-03-14', 1, lossRequest)).id, loss.id);
  await adjust('discard', '2027-03-15', 1);
  assert.equal(await balance('2027-03-11'), 16);
  assert.equal(await balance('2027-03-12'), 5);
  assert.equal(await balance('2027-03-14'), 4);
  assert.equal(await balance('2027-03-15'), 3);
  assert.equal(await balance('2027-03-15', 'other'), 5);
  await assert.rejects(adjust('loss', '2027-03-02', 4), { code: 'P4501' });
  assert.equal(await balance('2027-03-15'), 3);

  const tooEarly = () => row(`select * from public.save_garden_history_event(
    $1,$2,1,$3,'2027-02-28','Moved transplant','',$4,'bed',$5)`,
    [gardenId, completed.completion_event_id, crypto.randomUUID(), gardenDocument, bed.id]);
  await assert.rejects(tooEarly(), { code: 'P4501' });
  assert.equal(await balance('2027-03-15'), 3);
  await db.query('select public.delete_garden_history_event($1,$2,1,$3)',
    [gardenId, completed.completion_event_id, crypto.randomUUID()]);
  assert.equal(await balance('2027-03-15'), 14);
  const competing = await Promise.allSettled([
    adjust('loss', '2027-03-16', 14),
    adjust('discard', '2027-03-16', 14),
  ]);
  assert.equal(competing.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(competing.find(result => result.status === 'rejected').reason.code, 'P4501');
  assert.equal(await balance('2027-03-16'), 0);
  await asUser(outsider);
  assert.equal(await balance('2027-03-15'), 0);
  await assert.rejects(adjust('loss', '2027-03-16', 1), { code: '42501' });
});

test('recorded outcomes remove occupied positions once and retain harvest weight in shared history', async () => {
  await asUser(owner);
  const { today } = await row("select to_char(now() at time zone 'UTC','YYYY-MM-DD') as today");
  const area = patternArea('alternating', { occupiedPlantPositions: ['0:0:0', '1:1:0'] });
  const document = { ...gardenDocument, beds: [{ ...bed, areaPlan: patternPlan(area) }] };
  const id = (await row('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,200,300,$3,$4) returning id',
    [owner, 'Outcomes', [], { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }])).id;
  await db.query('select public.share_garden($1,$2)', [id, 'editor@example.test']);
  const initial = await row(`select * from public.save_garden_history_event($1,$2,null,$2,$3,'Planted','',$4,'layout',null)`,
    [id, crypto.randomUUID(), today, document]);
  const harvestRequest = crypto.randomUUID();
  const record = (layout, positions, kind, weight, cropKey, request = crypto.randomUUID()) => row(
    'select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,\'UTC\',$6,$7,$8,$9,$10,$11,$12)',
    [id, layout.id, layout.version, request, today, bed.id, area.id, cropKey, JSON.stringify(positions), kind, weight, kind]);

  await asUser(outsider);
  await assert.rejects(record(initial, ['0:0:0'], 'harvested', 350, 'crop-a'), { code: '42501' });
  await asUser(editor);
  await assert.rejects(record(initial, ['0:0:1'], 'harvested', 350, 'crop-a'), { code: '22023' });
  await assert.rejects(record(initial, ['1:1:0'], 'harvested', 350, 'crop-a'), { code: '22023' });
  await assert.rejects(record(initial, ['0:0:0', '0:0:0'], 'harvested', null, 'crop-a'), { code: '22023' });
  await assert.rejects(record(initial, ['0:0:0'], 'dead', 350, 'crop-a'), { code: '22023' });

  const harvested = await record(initial, ['0:0:0'], 'harvested', 350, 'crop-a', harvestRequest);
  assert.deepEqual(harvested.display_snapshot.beds[0].areaPlan.areas[0].occupiedPlantPositions, ['1:1:0']);
  assert.equal(harvested.plant_outcome.weightGrams, 350);
  assert.equal(harvested.plant_outcome.plant.id, 'crop-a');
  assert.equal((await record(initial, ['0:0:0'], 'harvested', 350, 'crop-a', harvestRequest)).id, harvested.id);
  await assert.rejects(record(initial, ['0:0:0'], 'harvested', 351, 'crop-a', harvestRequest), { code: '40001' });
  await assert.rejects(record(initial, ['1:1:0'], 'dead', null, 'crop-b'), { code: '40001' });
  await assert.rejects(record(harvested, ['0:0:0'], 'dead', null, 'crop-a'), { code: '22023' });

  const dead = await record(harvested, ['1:1:0'], 'dead', null, 'crop-b');
  assert.deepEqual(dead.display_snapshot.beds[0].areaPlan.areas[0].occupiedPlantPositions, []);
  assert.equal(dead.plant_outcome.kind, 'dead');
  await asUser(owner);
  const { plant_outcome: summary } = await row('select plant_outcome from public.garden_work_events where id=$1', [harvested.id]);
  assert.deepEqual(summary, { count: 1, kind: 'harvested', weightGrams: 350, areaId: area.id, plant: harvested.plant_outcome.plant });
  assert.deepEqual((await row('select display_snapshot from public.garden_layout_events where id=$1', [initial.id])).display_snapshot, document);
});

test('outcomes preserve both older planting plans and format-5 row areas', async () => {
  await asUser(owner);
  const { today } = await row("select to_char(now() at time zone 'UTC','YYYY-MM-DD') as today");
  const { pattern, kind, mulch, name, purpose, ...rowArea } = cropArea;
  const legacyArea = { ...rowArea, plant: pattern.plant, plantSpacingCm: pattern.plantSpacingCm };
  const plans = [
    { plantingPlan: { version: 2, respectAreaSpacing: true, areas: [legacyArea], advice: [] } },
    { areaPlan: { version: 5, respectAreaSpacing: false, areas: [{ ...legacyArea, kind, mulch, name, purpose }] } },
  ];
  for (const plan of plans) {
    const document = { ...gardenDocument, beds: [{ ...bed, ...plan }] };
    const id = (await row('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,200,300,$3,$4) returning id',
      [owner, 'Older rows', [], { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }])).id;
    const initial = await row(`select * from public.save_garden_history_event($1,$2,null,$2,$3,'Planted','',$4,'layout',null)`,
      [id, crypto.randomUUID(), today, document]);
    const result = await row(`select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,'dead',null,'Loss')`,
      [id, initial.id, initial.version, crypto.randomUUID(), today, bed.id, legacyArea.id, pattern.plant.id, '["0:0:0"]']);
    const planKey = Object.keys(plan)[0];
    const updated = result.display_snapshot.beds[0][planKey];
    assert.equal(updated.version, plan[planKey].version);
    assert.ok(updated.areas[0].occupiedPlantPositions.includes('0:0:1'));
    assert.ok(!updated.areas[0].occupiedPlantPositions.includes('0:0:0'));
  }
});

test('outcome batches save backdated picking and mixed yields without rewriting earlier layouts', async () => {
  await asUser(owner);
  const { today, yesterday, tomorrow } = await row(`select to_char(now() at time zone 'UTC','YYYY-MM-DD') as today,
    to_char((now() at time zone 'UTC')-interval '1 day','YYYY-MM-DD') as yesterday,
    to_char((now() at time zone 'UTC')+interval '1 day','YYYY-MM-DD') as tomorrow`);
  const area = patternArea('alternating', { occupiedPlantPositions: ['0:0:0', '1:1:0'] });
  const document = { ...gardenDocument, beds: [{ ...bed, areaPlan: patternPlan(area) }] };
  const id = (await row('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,200,300,$3,$4) returning id',
    [owner, 'Outcome batches', [], { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }])).id;
  await db.query('select public.share_garden($1,$2)', [id, 'editor@example.test']);
  const initial = await row(`select * from public.save_garden_history_event($1,$2,null,$2,$3,'Planted','',$4,'layout',null)`,
    [id, crypto.randomUUID(), yesterday, document]);
  const groups = [{ cropKey: 'crop-a', positions: ['0:0:0'], weightGrams: 275 }, { cropKey: 'crop-b', positions: ['1:1:0'], weightGrams: 125 }];
  const record = (layout, items, kind, date = yesterday, request = crypto.randomUUID(), notes = 'Before rain') => row(
    `select * from public.record_garden_plant_outcome_batch($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,'Outcome',$10)`,
    [id, layout.id, layout.version, request, date, bed.id, area.id, JSON.stringify(items), kind, notes]);

  await asUser(outsider);
  await assert.rejects(record(initial, groups, 'picked'), { code: '42501' });
  await asUser(editor);
  await assert.rejects(record(initial, groups, 'picked', tomorrow), { code: '22023' });
  await assert.rejects(record(initial, groups, 'dead'), { code: '22023' });
  await assert.rejects(record(initial, [...groups, groups[0]], 'harvested'), { code: '22023' });
  await assert.rejects(record(initial, [groups[0], { ...groups[1], positions: ['0:0:0'] }], 'harvested'), { code: '22023' });

  const request = crypto.randomUUID();
  const picked = await record(initial, groups, 'picked', yesterday, request);
  assert.equal(picked.plant_outcome.occurredOn, yesterday);
  assert.equal(picked.event_date.toISOString().slice(0, 10), today);
  assert.equal(picked.notes, 'Before rain');
  assert.deepEqual(picked.display_snapshot, document);
  assert.equal((await record(initial, groups, 'picked', yesterday, request)).id, picked.id);
  await assert.rejects(record(initial, groups, 'picked', yesterday, request, 'Different comment'), { code: '40001' });
  await assert.rejects(record(initial, groups, 'harvested'), { code: '40001' });

  const harvested = await record(picked, groups, 'harvested');
  assert.deepEqual(harvested.display_snapshot.beds[0].areaPlan.areas[0].occupiedPlantPositions, []);
  assert.deepEqual(harvested.plant_outcome.groups.map(group => [group.plant.id, group.count, group.weightGrams]), [
    ['crop-a', 1, 275], ['crop-b', 1, 125],
  ]);
  assert.deepEqual((await row('select display_snapshot from public.garden_layout_events where id=$1', [initial.id])).display_snapshot, document);
  const { plant_outcome: compact } = await row('select plant_outcome from public.garden_work_events where id=$1', [picked.id]);
  assert.ok(compact.groups.every(group => !('positions' in group)));
});
