import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { actAs, createDatabase } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

const [owner, editor, outsider] = Array.from({ length: 3 }, () => crypto.randomUUID());
const dimensions = { widthCm: 200, lengthCm: 300 };
const cropArea = patternArea('single');
const gardenDocument = { name: 'Spring garden', dimensions, beds: [{ ...bed, areaPlan: patternPlan(cropArea) }] };
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
let db, garden;

const row = async (sql, params) => (await db.query(sql, params)).rows[0];
const asUser = (id) => actAs(db, id);

const createGarden = async (name) =>
  (
    await row(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,200,300,$3) returning id',
      [owner, name, location],
    )
  ).id;

const review = async (gardenId, draftId, version, today) =>
  (await row('select public.review_garden_draft($1,$2,$3,$4) as info', [gardenId, draftId, version, today])).info;

const schedule = async (gardenId, draftId, version, today, rows, request = crypto.randomUUID()) => {
  const info = await review(gardenId, draftId, version, today);
  return (
    await db.query('select * from public.schedule_garden_activities($1,$2,$3,$4,$5,$6,$7,$8)', [
      gardenId,
      draftId,
      version,
      today,
      info.baseId,
      info.baseVersion,
      request,
      JSON.stringify(rows),
    ])
  ).rows;
};

// A whole garden recorded on a date.
const recordScene = (gardenId, date, document) =>
  row(`select * from public.save_garden_record($1,$2,null,$3,$4,'Planted','',$5,'layout',null)`, [
    gardenId,
    crypto.randomUUID(),
    crypto.randomUUID(),
    date,
    document,
  ]);

before(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'outsider@example.test' },
  });
  await seedCatalogue(db);
  await asUser(owner);
  garden = await createGarden(gardenDocument.name);
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
});

after(() => db.close());

test('draft seedbeds persist with garden permissions and stay out of scheduled and recorded layouts', async () => {
  const id = crypto.randomUUID();
  const link = { bedId: bed.id, areaId: cropArea.id, cropKey: cropArea.pattern.plant.id };
  const plant = { id: link.cropKey, name: cropArea.pattern.plant.name, typeVersion: 1 };
  const draftSeedbed = { links: [link], manual: [{ plant, seeds: 4 }] };
  const document = { ...gardenDocument, seedbed: draftSeedbed };
  const saveDraft = (version, next, request = crypto.randomUUID()) =>
    row('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      garden,
      id,
      version,
      request,
      'Draft with sowings',
      next,
    ]);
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
  const request = crypto.randomUUID();
  const saved = await saveDraft(1, { ...document, seedbed: changed }, request);
  assert.deepEqual(saved.document.seedbed, changed);
  assert.equal((await saveDraft(1, { ...document, seedbed: changed }, request)).version, 2);
  await assert.rejects(saveDraft(1, document), { code: '40001' });
  // The document is stored as sent: a save without a seedbed removes it.
  assert.equal((await saveDraft(2, gardenDocument)).document.seedbed, undefined);
  await saveDraft(3, { ...document, seedbed: changed });
  const [plan] = await schedule(garden, id, 4, '2026-04-01', [
    { activityType: 'care', plannedDate: '2026-04-10', title: 'Draft care' },
  ]);
  assert.deepEqual(plan.planned_snapshot, gardenDocument);
  const event = await row(
    `select * from public.record_garden_draft(
    $1,$2,4,$3,$4,current_date,'Recorded draft','',null)`,
    [garden, id, crypto.randomUUID(), crypto.randomUUID()],
  );
  assert.deepEqual(event.scene, gardenDocument);
  const emptied = { links: [], manual: [] };
  assert.deepEqual((await saveDraft(4, { ...document, seedbed: emptied })).document.seedbed, emptied);
  await asUser(outsider);
  assert.equal(await readDraft(), undefined);
  await assert.rejects(saveDraft(5, document), { code: '42501' });
});

test('recorded seedbed work freezes the draft, deducts actual work, and rejects overdrafts atomically', async () => {
  await asUser(owner);
  const gardenId = await createGarden('Recorded seedbed');
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
  const draftId = crypto.randomUUID();
  const cropKey = cropArea.pattern.plant.id;
  const plant = { id: cropKey, name: cropArea.pattern.plant.name, typeVersion: 1 };
  const otherCultivar = { ...plant, cultivarId: 'other', cultivarName: 'Other cultivar', cultivarVersion: 1 };
  const source = { bedId: bed.id, bedName: bed.name, areaId: cropArea.id, areaNumber: 1, count: 12 };
  const document = {
    ...gardenDocument,
    seedbed: {
      links: [{ bedId: bed.id, areaId: cropArea.id, cropKey }],
      manual: [
        { plant, seeds: 4 },
        { plant: otherCultivar, seeds: 5 },
      ],
    },
  };
  // The bed exists with its area prepared, so the transplant has somewhere to go.
  const { pattern: _pattern, rowDirection: _direction, rowCount: _count, rowSpacingCm: _spacing, ...bounds } = cropArea;
  await recordScene(gardenId, '2026-02-01', {
    ...gardenDocument,
    beds: [{ ...bed, areaPlan: patternPlan({ ...bounds, kind: 'unplanted', prepared: true }) }],
  });
  const saveDraft = (version, next) =>
    row('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      gardenId,
      draftId,
      version,
      crypto.randomUUID(),
      'Seedbed and beds',
      next,
    ]);
  await saveDraft(null, document);
  const today = '2026-03-20';
  const plan = async (type, date, lines, request) =>
    (
      await schedule(
        gardenId,
        draftId,
        1,
        today,
        [
          {
            activityType: type,
            plannedDate: date,
            title: type,
            seedbedPlan: lines,
            ...(type === 'transplant' ? { bedId: bed.id } : {}),
          },
        ],
        request,
      )
    )[0];
  const wantSow = [
    { plant, planned: 16, buffer: 4, sources: [source] },
    { plant: otherCultivar, planned: 5, buffer: 5, sources: [] },
  ];
  const wantTransplant = [{ plant, planned: 12, buffer: 0, sources: [source] }];
  const sowRequestId = crypto.randomUUID();
  const sow = await plan('seedbed_sowing', '2026-03-01', wantSow, sowRequestId);
  assert.deepEqual(sow.seedbed_plan, wantSow);
  assert.equal(sow.planned_snapshot.seedbed, undefined);
  assert.equal((await plan('seedbed_sowing', '2026-03-01', wantSow, sowRequestId)).id, sow.id);
  await assert.rejects(plan('seedbed_sowing', '2026-03-01', [{ ...wantSow[0], planned: 15 }, wantSow[1]]), {
    code: 'P4502',
  });
  await assert.rejects(plan('seedbed_sowing', '2026-03-01', [{ ...wantSow[0], planned: 16.5 }, wantSow[1]]), {
    code: 'P4502',
  });
  const transplant = await plan('transplant', '2026-03-12', wantTransplant);
  assert.equal(transplant.bed_id, bed.id);
  const cancelled = await plan('seedbed_sowing', '2026-03-08', wantSow);
  await row('select * from public.revise_garden_activity($1,$2,1,$3,$4,$5,$6,$7,$8,true)', [
    gardenId,
    cancelled.id,
    crypto.randomUUID(),
    '2026-03-08',
    'Cancelled sowing',
    '',
    '',
    '[]',
  ]);
  const items = (actual, lost = 0, discarded = 0) => ({ actual, lost, discarded });
  const complete = (task, date, quantities, request = crypto.randomUUID()) =>
    row('select * from public.complete_garden_activity($1,$2,1,$3,$4,$5,true,$6)', [
      gardenId,
      task.id,
      request,
      date,
      '',
      quantities === null ? null : JSON.stringify(quantities),
    ]);
  const adjust = (kind, date, count, request = crypto.randomUUID(), crop = cropKey) =>
    row(
      `
    select * from public.record_garden_seedbed_adjustment($1,$2,$3,$4,$5,$6,'Verified adjustment','')
  `,
      [gardenId, request, kind, date, crop, count],
    );
  const history = () =>
    row('select count(*) as count from public.garden_records where garden_id=$1 and deleted_at is null', [gardenId]);
  async function balance(date, cultivar = '') {
    const result = await row(
      `select coalesce(sum((item->>'sown')::int - (item->>'transplanted')::int
      - (item->>'lost')::int - (item->>'discarded')::int),0) as count
      from public.garden_seedbed_events e cross join lateral jsonb_array_elements(e.changes) item
      where garden_id=$1 and event_date<=$2 and deleted_at is null and item#>>'{plant,id}'=$3
        and coalesce(item#>>'{plant,cultivarId}','')=$4`,
      [gardenId, date, cropKey, cultivar],
    );
    return result.count;
  }
  await assert.rejects(complete(transplant, '2026-03-12', [items(10)]), { code: 'P4501' });
  assert.equal((await history()).count, 1);
  assert.equal(
    (await row('select status from public.garden_activities where id=$1', [transplant.id])).status,
    'planned',
  );
  await assert.rejects(complete(cancelled, '2026-03-08', [items(16), items(5)]), { code: '40001' });
  // Seedbed work needs its actual quantities: one whole number per line, no losses with a sowing.
  await assert.rejects(complete(sow, '2026-03-01', null), { code: 'P4502' });
  await assert.rejects(complete(sow, '2026-03-01', [items(16)]), { code: 'P4502' });
  await assert.rejects(complete(sow, '2026-03-01', [items(16.5), items(5)]), { code: 'P4502' });
  await assert.rejects(complete(sow, '2026-03-01', [items(16, 1), items(5)]), { code: 'P4502' });
  await assert.rejects(complete(sow, '2026-03-01', [items(0), items(0)]), { code: 'P4502' });
  // The plan was frozen when it was scheduled: emptying the draft's seedbed does not change it.
  await saveDraft(1, { ...document, seedbed: { links: [], manual: [] } });
  const sowRequest = crypto.randomUUID();
  const sown = await complete(sow, '2026-03-01', [items(16), items(5)], sowRequest);
  assert.equal(sown.completion_record_id, null);
  assert.deepEqual(await complete(sow, '2026-03-01', [items(16), items(5)], sowRequest), sown);
  assert.equal(sown.version, 2);
  await assert.rejects(complete(sow, '2026-03-01', [items(15), items(5)], sowRequest), { code: '22023' });
  assert.equal((await history()).count, 1);
  assert.equal(await balance('2026-02-28'), 0);
  assert.equal(await balance('2026-03-01'), 16);

  await asUser(editor);
  const transplantRequest = crypto.randomUUID();
  const completed = await complete(transplant, '2026-03-12', [items(10, 1)], transplantRequest);
  assert.equal(
    (await complete(transplant, '2026-03-12', [items(10, 1)], transplantRequest)).completion_record_id,
    completed.completion_record_id,
  );
  assert.equal((await history()).count, 2);
  const stock = await row('select * from public.garden_seedbed_events where activity_id=$1', [transplant.id]);
  assert.equal(stock.record_id, completed.completion_record_id);
  assert.equal(stock.kind, 'transplant');
  const lossRequest = crypto.randomUUID();
  const loss = await adjust('loss', '2026-03-14', 1, lossRequest);
  assert.equal(loss.activity_type, 'seedbed_loss');
  assert.equal(loss.status, 'completed');
  assert.deepEqual(await adjust('loss', '2026-03-14', 1, lossRequest), loss);
  await assert.rejects(adjust('loss', '2026-03-14', 2, lossRequest), { code: '22023' });
  await adjust('discard', '2026-03-15', 1);
  for (const [kind, count, crop] of [
    ['sowing', 1, cropKey],
    ['loss', 0, cropKey],
    ['loss', 1.5, cropKey],
    ['loss', 1, null],
  ])
    await assert.rejects(adjust(kind, '2026-03-15', count, crypto.randomUUID(), crop));
  await assert.rejects(adjust('loss', '2026-03-15', 1, crypto.randomUUID(), 'never-sown'), { code: 'P4501' });
  assert.equal(await balance('2026-03-11'), 16);
  assert.equal(await balance('2026-03-12'), 5);
  assert.equal(await balance('2026-03-14'), 4);
  assert.equal(await balance('2026-03-15'), 3);
  assert.equal(await balance('2026-03-15', 'other'), 5);
  await assert.rejects(adjust('loss', '2026-03-02', 4), { code: 'P4501' });
  assert.equal(await balance('2026-03-15'), 3);

  // The seedbed follows the record of the transplant: its date and its deletion.
  const recorded = await row('select * from public.garden_records where id=$1', [completed.completion_record_id]);
  assert.equal(recorded.scene.beds[0].areaPlan.areas[0].kind, 'rows');
  const move = (date) =>
    row('select * from public.save_garden_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
      gardenId,
      recorded.id,
      recorded.version,
      crypto.randomUUID(),
      date,
      'Moved transplant',
      '',
      recorded.scene,
      'bed',
      bed.id,
    ]);
  await assert.rejects(move('2026-02-28'), { code: 'P4501' });
  assert.equal(await balance('2026-03-15'), 3);
  const moved = await move('2026-03-10');
  assert.equal(await balance('2026-03-10'), 5);
  await db.query('select public.delete_garden_record($1,$2,$3,$4)', [
    gardenId,
    moved.id,
    moved.version,
    crypto.randomUUID(),
  ]);
  assert.equal(await balance('2026-03-15'), 14);
  const competing = await Promise.allSettled([adjust('loss', '2026-03-16', 14), adjust('discard', '2026-03-16', 14)]);
  assert.equal(competing.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(competing.find((result) => result.status === 'rejected').reason.code, 'P4501');
  assert.equal(await balance('2026-03-16'), 0);
  await assert.rejects(db.query('update public.garden_seedbed_events set deleted_at=now()'), { code: '42501' });
  await asUser(outsider);
  assert.equal(await balance('2026-03-15'), 0);
  await assert.rejects(adjust('loss', '2026-03-16', 1), { code: '42501' });
});

test('recorded outcomes remove occupied positions once and retain harvest weight in shared history', async () => {
  await asUser(owner);
  const { today } = await row("select to_char(now() at time zone 'UTC','YYYY-MM-DD') as today");
  const area = patternArea('alternating', { occupiedPlantPositions: ['0:0:0', '1:1:0'] });
  const document = { ...gardenDocument, beds: [{ ...bed, areaPlan: patternPlan(area) }] };
  const id = await createGarden('Outcomes');
  await db.query('select public.share_garden($1,$2)', [id, 'editor@example.test']);
  const initial = await recordScene(id, today, document);
  const harvestRequest = crypto.randomUUID();
  const record = (layout, positions, kind, weight, cropKey, request = crypto.randomUUID()) =>
    row("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10,$11)", [
      id,
      layout.id,
      layout.version,
      request,
      today,
      bed.id,
      area.id,
      JSON.stringify([{ cropKey, positions, weightGrams: weight }]),
      kind,
      kind,
      '',
    ]);

  await asUser(outsider);
  await assert.rejects(record(initial, ['0:0:0'], 'harvested', 350, 'crop-a'), { code: '42501' });
  await asUser(editor);
  await assert.rejects(record(initial, ['0:0:1'], 'harvested', 350, 'crop-a'), { code: '22023' });
  await assert.rejects(record(initial, ['1:1:0'], 'harvested', 350, 'crop-a'), { code: '22023' });
  await assert.rejects(record(initial, ['0:0:0', '0:0:0'], 'harvested', null, 'crop-a'), { code: '22023' });
  await assert.rejects(record(initial, ['0:0:0'], 'dead', 350, 'crop-a'), { code: '22023' });
  await assert.rejects(record(initial, ['0:0:0'], 'harvested', 350.5, 'crop-a'), { code: '22023' });
  await assert.rejects(record(initial, ['0:0:0'], 'eaten', null, 'crop-a'), { code: '22023' });

  const harvested = await record(initial, ['0:0:0'], 'harvested', 350, 'crop-a', harvestRequest);
  assert.equal(harvested.kind, 'bed');
  assert.equal(harvested.bed_id, bed.id);
  assert.deepEqual(harvested.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions, ['1:1:0']);
  assert.equal(harvested.plant_outcome.groups[0].weightGrams, 350);
  assert.equal(harvested.plant_outcome.groups[0].plant.id, 'crop-a');
  assert.equal((await record(initial, ['0:0:0'], 'harvested', 350, 'crop-a', harvestRequest)).id, harvested.id);
  await assert.rejects(record(initial, ['0:0:0'], 'harvested', 351, 'crop-a', harvestRequest), { code: '40001' });
  await assert.rejects(record(initial, ['1:1:0'], 'dead', null, 'crop-b'), { code: '40001' });
  await assert.rejects(record(harvested, ['0:0:0'], 'dead', null, 'crop-a'), { code: '22023' });

  const dead = await record(harvested, ['1:1:0'], 'dead', null, 'crop-b');
  assert.deepEqual(dead.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions, []);
  assert.equal(dead.plant_outcome.kind, 'dead');
  await asUser(owner);
  const { plant_outcome: summary } = await row('select plant_outcome from public.garden_record_summaries where id=$1', [
    harvested.id,
  ]);
  assert.deepEqual(summary, {
    kind: 'harvested',
    areaId: area.id,
    occurredOn: today,
    groups: [{ count: 1, weightGrams: 350, plant: harvested.plant_outcome.groups[0].plant }],
  });
  assert.deepEqual((await row('select scene from public.garden_records where id=$1', [initial.id])).scene, document);
});

test('outcome batches save backdated picking and mixed yields without rewriting earlier layouts', async () => {
  await asUser(owner);
  const { today, yesterday, tomorrow } = await row(`select to_char(now() at time zone 'UTC','YYYY-MM-DD') as today,
    to_char((now() at time zone 'UTC')-interval '1 day','YYYY-MM-DD') as yesterday,
    to_char((now() at time zone 'UTC')+interval '1 day','YYYY-MM-DD') as tomorrow`);
  const area = patternArea('alternating', { occupiedPlantPositions: ['0:0:0', '1:1:0'] });
  const document = { ...gardenDocument, beds: [{ ...bed, areaPlan: patternPlan(area) }] };
  const id = await createGarden('Outcome batches');
  await db.query('select public.share_garden($1,$2)', [id, 'editor@example.test']);
  const initial = await recordScene(id, yesterday, document);
  const groups = [
    { cropKey: 'crop-a', positions: ['0:0:0'], weightGrams: 275 },
    { cropKey: 'crop-b', positions: ['1:1:0'], weightGrams: 125 },
  ];
  const record = (layout, items, kind, date = yesterday, request = crypto.randomUUID(), notes = 'Before rain') =>
    row(`select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,'Outcome',$10)`, [
      id,
      layout.id,
      layout.version,
      request,
      date,
      bed.id,
      area.id,
      JSON.stringify(items),
      kind,
      notes,
    ]);

  await asUser(outsider);
  await assert.rejects(record(initial, groups, 'picked'), { code: '42501' });
  await asUser(editor);
  await assert.rejects(record(initial, groups, 'picked', tomorrow), { code: '22023' });
  await assert.rejects(record(initial, groups, 'dead'), { code: '22023' });
  await assert.rejects(record(initial, [], 'picked'), { code: '22023' });
  await assert.rejects(record(initial, [...groups, groups[0]], 'harvested'), { code: '22023' });
  await assert.rejects(record(initial, [groups[0], { ...groups[1], positions: ['0:0:0'] }], 'harvested'), {
    code: '22023',
  });
  await assert.rejects(record(initial, [{ ...groups[0], extra: true }], 'harvested'), { code: '22023' });

  const request = crypto.randomUUID();
  const picked = await record(initial, groups, 'picked', yesterday, request);
  assert.equal(picked.plant_outcome.occurredOn, yesterday);
  assert.equal(picked.record_date.toISOString().slice(0, 10), today);
  assert.equal(picked.notes, 'Before rain');
  assert.deepEqual(picked.scene, document);
  assert.equal((await record(initial, groups, 'picked', yesterday, request)).id, picked.id);
  await assert.rejects(record(initial, groups, 'picked', yesterday, request, 'Different comment'), { code: '40001' });
  await assert.rejects(record(initial, groups, 'harvested'), { code: '40001' });

  const harvested = await record(picked, groups, 'harvested');
  assert.deepEqual(harvested.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions, []);
  assert.deepEqual(
    harvested.plant_outcome.groups.map((group) => [group.plant.id, group.count, group.weightGrams]),
    [
      ['crop-a', 1, 275],
      ['crop-b', 1, 125],
    ],
  );
  assert.deepEqual((await row('select scene from public.garden_records where id=$1', [initial.id])).scene, document);
  const { plant_outcome: compact } = await row('select plant_outcome from public.garden_record_summaries where id=$1', [
    picked.id,
  ]);
  assert.ok(compact.groups.every((group) => !('positions' in group) && !('cropKey' in group)));
});
