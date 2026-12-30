import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

const [owner, editor, outsider] = Array.from({ length: 3 }, () => crypto.randomUUID());
const dimensions = { widthCm: 200, lengthCm: 300 };
const cropArea = patternArea('single');
const gardenDocument = { name: 'Spring garden', dimensions, beds: [{ ...bed, areaPlan: patternPlan(cropArea) }] };
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
let db, garden;

const row = async (sql, params) => (await db.query(sql, params)).rows[0];

const createGarden = async (name) =>
  (
    await row(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,200,300,$3) returning id',
      [owner, name, location],
    )
  ).id;

const review = async (gardenId, draftId, version) =>
  (await row("select public.review_garden_draft($1,$2,$3,'UTC') as info", [gardenId, draftId, version])).info;

const schedule = async (gardenId, draftId, version, rows, request = crypto.randomUUID()) => {
  const info = await review(gardenId, draftId, version);
  return (
    await db.query("select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)", [
      gardenId,
      draftId,
      version,
      info.baseId,
      info.baseVersion,
      request,
      JSON.stringify(rows),
    ])
  ).rows;
};

// A whole garden recorded on a date.
const recordScene = (gardenId, date, document) =>
  row(`select * from public.save_garden_record($1,$2,null,$3,$4,'UTC','Planted','',$5,'layout',null)`, [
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
  await db.as(owner);
  garden = await createGarden(gardenDocument.name);
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
});

after(() => db.close());

test('draft seedbeds persist with garden permissions and stay out of scheduled and recorded layouts', async () => {
  const id = crypto.randomUUID();
  const link = { bedId: bed.id, areaId: cropArea.id, cropKey: cropArea.pattern.crop.id, transplantOnly: true };
  const crop = { id: link.cropKey, name: cropArea.pattern.crop.name, typeVersion: 1 };
  const draftSeedbed = { links: [link], manual: [{ crop, seeds: 4 }] };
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
  await db.as(owner);
  assert.deepEqual((await saveDraft(null, document)).document.seedbed, draftSeedbed);
  const duplicateLink = { ...document, seedbed: { ...draftSeedbed, links: [link, link] } };
  await rejectsWith(saveDraft(1, duplicateLink), '23514');
  const fractionalBuffer = { ...document, seedbed: { ...draftSeedbed, manual: [{ crop, seeds: 1.5 }] } };
  await rejectsWith(saveDraft(1, fractionalBuffer), '23514');
  await db.as(editor);
  assert.deepEqual((await readDraft()).document.seedbed, draftSeedbed);
  const changed = { ...draftSeedbed, manual: [{ crop, seeds: 6 }] };
  const request = crypto.randomUUID();
  const saved = await saveDraft(1, { ...document, seedbed: changed }, request);
  assert.deepEqual(saved.document.seedbed, changed);
  assert.equal((await saveDraft(1, { ...document, seedbed: changed }, request)).version, 2);
  await rejectsWith(saveDraft(1, document), '40001');
  // The document is stored as sent: a save without a seedbed removes it.
  assert.equal((await saveDraft(2, gardenDocument)).document.seedbed, undefined);
  await saveDraft(3, { ...document, seedbed: changed });
  const [plan] = await schedule(garden, id, 4, [
    { activityType: 'care', plannedDate: '2026-04-10', title: 'Draft care' },
  ]);
  assert.deepEqual(plan.planned_snapshot, gardenDocument);
  const event = await row(
    `select * from public.record_garden_draft(
    $1,$2,4,$3,$4,current_date,'Recorded draft','',null,'UTC')`,
    [garden, id, crypto.randomUUID(), crypto.randomUUID()],
  );
  assert.deepEqual(event.scene, gardenDocument);
  const emptied = { links: [], manual: [] };
  assert.deepEqual((await saveDraft(4, { ...document, seedbed: emptied })).document.seedbed, emptied);
  await db.as(outsider);
  assert.equal(await readDraft(), undefined);
  await rejectsWith(saveDraft(5, document), '42501');
});

test('recorded seedbed work freezes the draft, deducts actual work, and rejects overdrafts atomically', async () => {
  await db.as(owner);
  const gardenId = await createGarden('Recorded seedbed');
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
  const draftId = crypto.randomUUID();
  const cropKey = cropArea.pattern.crop.id;
  const crop = { id: cropKey, name: cropArea.pattern.crop.name, typeVersion: 1 };
  const otherCultivar = { ...crop, cultivarId: 'other', cultivarName: 'Other cultivar', cultivarVersion: 1 };
  const source = { bedId: bed.id, bedName: bed.name, areaId: cropArea.id, areaNumber: 1, count: 12 };
  const document = {
    ...gardenDocument,
    seedbed: {
      links: [{ bedId: bed.id, areaId: cropArea.id, cropKey, transplantOnly: true }],
      manual: [
        { crop, seeds: 4 },
        { crop: otherCultivar, seeds: 5 },
      ],
    },
  };
  // The bed exists with its area prepared, so the transplant has somewhere to go.
  await recordScene(gardenId, '2026-02-01', {
    ...gardenDocument,
    beds: [{ ...bed, areaPlan: patternPlan(clearedGround(cropArea)) }],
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
  const plan = async (type, date, lines, request) =>
    (
      await schedule(
        gardenId,
        draftId,
        1,
        [
          {
            activityType: type,
            plannedDate: date,
            title: type,
            seedbedLines: lines,
            ...(type === 'transplant' ? { bedId: bed.id, areaId: cropArea.id, transplantBatch: batch } : {}),
          },
        ],
        request,
      )
    )[0];
  const wantSow = [
    { crop, planned: 16, buffer: 4, sources: [source] },
    { crop: otherCultivar, planned: 5, buffer: 5, sources: [] },
  ];
  const wantTransplant = [{ crop, planned: 12, buffer: 0, sources: [source] }];
  const positions = ['0:0:0', '0:0:1', '0:0:2', '0:0:3', '0:0:4', '0:0:5'].flatMap((id) => [id, `1${id.slice(1)}`]);
  const batch = { cropKey, source: 'seedbed', positions, seedbedCount: 12 };
  const sowRequestId = crypto.randomUUID();
  const sow = await plan('seedbed_sowing', '2026-03-01', wantSow, sowRequestId);
  assert.deepEqual(sow.seedbed_lines, wantSow);
  assert.equal(sow.planned_snapshot.seedbed, undefined);
  assert.equal((await plan('seedbed_sowing', '2026-03-01', wantSow, sowRequestId)).id, sow.id);
  await rejectsWith(plan('seedbed_sowing', '2026-03-01', [{ ...wantSow[0], planned: 15 }, wantSow[1]]), 'P4502');
  await rejectsWith(plan('seedbed_sowing', '2026-03-01', [{ ...wantSow[0], planned: 16.5 }, wantSow[1]]), 'P4502');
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
  const complete = (activity, date, quantities, request = crypto.randomUUID()) =>
    row(
      "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,1,$3,$4,'UTC',$5,true,$6)->'activity')).*",
      [gardenId, activity.id, request, date, '', quantities === null ? null : JSON.stringify(quantities)],
    );
  const adjust = (kind, date, count, request = crypto.randomUUID(), crop = cropKey) =>
    row(
      `
    select * from public.record_garden_seedbed_adjustment($1,$2,$3,$4,'UTC',$5,$6,'Verified adjustment','')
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
      where garden_id=$1 and event_date<=$2 and deleted_at is null and item#>>'{crop,id}'=$3
        and coalesce(item#>>'{crop,cultivarId}','')=$4`,
      [gardenId, date, cropKey, cultivar],
    );
    return result.count;
  }
  const planted = (actual, lost = 0) => ({ ...items(actual, lost), positions: positions.slice(0, actual) });
  await rejectsWith(complete(transplant, '2026-03-12', [planted(10)]), 'P4501');
  assert.equal((await history()).count, 1);
  assert.equal(
    (await row('select status from public.garden_activities where id=$1', [transplant.id])).status,
    'planned',
  );
  await rejectsWith(complete(cancelled, '2026-03-08', [items(16), items(5)]), '40001');
  // Seedbed work needs its actual quantities: one whole number per line, no losses with a sowing.
  await rejectsWith(complete(sow, '2026-03-01', null), 'P4502');
  await rejectsWith(complete(sow, '2026-03-01', [items(16)]), 'P4502');
  await rejectsWith(complete(sow, '2026-03-01', [items(16.5), items(5)]), 'P4502');
  await rejectsWith(complete(sow, '2026-03-01', [items(16, 1), items(5)]), 'P4502');
  await rejectsWith(complete(sow, '2026-03-01', [items(0), items(0)]), 'P4502');
  // The plan was frozen when it was scheduled: emptying the draft's seedbed does not change it.
  await saveDraft(1, { ...document, seedbed: { links: [], manual: [] } });
  const sowRequest = crypto.randomUUID();
  const sown = await complete(sow, '2026-03-01', [items(16), items(5)], sowRequest);
  assert.equal(sown.completion_record_id, null);
  assert.deepEqual(await complete(sow, '2026-03-01', [items(16), items(5)], sowRequest), sown);
  assert.equal(sown.version, 2);
  await rejectsWith(complete(sow, '2026-03-01', [items(15), items(5)], sowRequest), '22023');
  assert.equal((await history()).count, 1);
  assert.equal(await balance('2026-02-28'), 0);
  assert.equal(await balance('2026-03-01'), 16);

  await db.as(editor);
  const transplantRequest = crypto.randomUUID();
  const completed = await complete(transplant, '2026-03-12', [planted(10, 1)], transplantRequest);
  assert.equal(
    (await complete(transplant, '2026-03-12', [planted(10, 1)], transplantRequest)).completion_record_id,
    completed.completion_record_id,
  );
  assert.equal((await history()).count, 2);
  const stock = await row('select * from public.garden_seedbed_events where activity_id=$1', [transplant.id]);
  assert.equal(stock.record_id, completed.completion_record_id);
  assert.equal(stock.kind, 'transplant');
  const lossRequest = crypto.randomUUID();
  const loss = await adjust('seedbed_loss', '2026-03-14', 1, lossRequest);
  assert.equal(loss.activity_type, 'seedbed_loss');
  assert.equal(loss.status, 'completed');
  assert.deepEqual(await adjust('seedbed_loss', '2026-03-14', 1, lossRequest), loss);
  await rejectsWith(adjust('seedbed_loss', '2026-03-14', 2, lossRequest), '22023');
  await adjust('seedbed_discard', '2026-03-15', 1);
  for (const [kind, count, crop, code] of [
    ['sowing', 1, cropKey, 'P4502'],
    ['seedbed_loss', 0, cropKey, 'P4502'],
    // Refused by the whole-number parameter before the function's own check.
    ['seedbed_loss', 1.5, cropKey, '22P02'],
    ['seedbed_loss', 1, null, 'P4502'],
  ])
    await rejectsWith(adjust(kind, '2026-03-15', count, crypto.randomUUID(), crop), code);
  await rejectsWith(adjust('seedbed_loss', '2026-03-15', 1, crypto.randomUUID(), 'never-sown'), 'P4501');
  assert.equal(await balance('2026-03-11'), 16);
  assert.equal(await balance('2026-03-12'), 5);
  assert.equal(await balance('2026-03-14'), 4);
  assert.equal(await balance('2026-03-15'), 3);
  assert.equal(await balance('2026-03-15', 'other'), 5);
  await rejectsWith(adjust('seedbed_loss', '2026-03-02', 4), 'P4501');
  assert.equal(await balance('2026-03-15'), 3);

  // The seedbed follows the record of the transplant: its date and its deletion.
  const recorded = await row('select * from public.garden_records where id=$1', [completed.completion_record_id]);
  assert.equal(recorded.scene.beds[0].areaPlan.areas[0].kind, 'rows');
  const move = (date) =>
    row("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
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
  await rejectsWith(move('2026-02-28'), 'P4501');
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
  const competing = await Promise.allSettled([
    adjust('seedbed_loss', '2026-03-16', 14),
    adjust('seedbed_discard', '2026-03-16', 14),
  ]);
  assert.equal(competing.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(competing.find((result) => result.status === 'rejected').reason.code, 'P4501');
  assert.equal(await balance('2026-03-16'), 0);
  await rejectsWith(db.query('update public.garden_seedbed_events set deleted_at=now()'), '42501');
  await db.as(outsider);
  assert.equal(await balance('2026-03-15'), 0);
  await rejectsWith(adjust('seedbed_loss', '2026-03-16', 1), '42501');
});

test('recorded outcomes remove occupied positions once and retain harvest weight in shared history', async () => {
  await db.as(owner);
  const { today } = await row("select to_char(now() at time zone 'UTC','YYYY-MM-DD') as today");
  const area = patternArea('alternating', { occupiedPlantPositions: ['0:0:0', '1:1:0'] });
  const document = { ...gardenDocument, beds: [{ ...bed, areaPlan: patternPlan(area) }] };
  const id = await createGarden('Outcomes');
  await db.query('select public.share_garden($1,$2)', [id, 'editor@example.test']);
  const initial = await recordScene(id, today, document);
  const harvestRequest = crypto.randomUUID();
  const record = (layout, positions, kind, weight, cropKey, request = crypto.randomUUID()) =>
    row("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
      id,
      layout.id,
      layout.version,
      request,
      today,
      bed.id,
      JSON.stringify([{ cropKey, areas: [{ areaId: area.id, positions }], weightGrams: weight }]),
      kind,
      kind,
      '',
    ]);

  await db.as(outsider);
  await rejectsWith(record(initial, ['0:0:0'], 'harvested', 350, 'crop-a'), '42501');
  await db.as(editor);
  await rejectsWith(record(initial, ['0:0:1'], 'harvested', 350, 'crop-a'), '22023');
  await rejectsWith(record(initial, ['1:1:0'], 'harvested', 350, 'crop-a'), '22023');
  await rejectsWith(record(initial, ['0:0:0', '0:0:0'], 'harvested', null, 'crop-a'), '22023');
  await rejectsWith(record(initial, ['0:0:0'], 'dead', 350, 'crop-a'), '22023');
  await rejectsWith(record(initial, ['0:0:0'], 'finished', 350, 'crop-a'), '22023');
  await rejectsWith(record(initial, ['0:0:0'], 'removed', null, 'crop-a'), '22023');
  await rejectsWith(record(initial, ['0:0:0'], 'harvested', 350.5, 'crop-a'), '22023');
  await rejectsWith(record(initial, ['0:0:0'], 'eaten', null, 'crop-a'), '22023');

  const harvested = await record(initial, ['0:0:0'], 'harvested', 350, 'crop-a', harvestRequest);
  assert.equal(harvested.kind, 'bed');
  assert.equal(harvested.bed_id, bed.id);
  assert.deepEqual(harvested.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions, ['1:1:0']);
  assert.equal(harvested.plant_outcome.groups[0].weightGrams, 350);
  assert.equal(harvested.plant_outcome.groups[0].crop.id, 'crop-a');
  assert.equal((await record(initial, ['0:0:0'], 'harvested', 350, 'crop-a', harvestRequest)).id, harvested.id);
  await rejectsWith(record(initial, ['0:0:0'], 'harvested', 351, 'crop-a', harvestRequest), '22023');
  await rejectsWith(record(initial, ['1:1:0'], 'dead', null, 'crop-b'), '40001');
  await rejectsWith(record(harvested, ['0:0:0'], 'dead', null, 'crop-a'), '22023');

  // A plant that died stays where it stands, with its mark, until work takes it out.
  const dead = await record(harvested, ['1:1:0'], 'dead', null, 'crop-b');
  assert.deepEqual(dead.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions, ['1:1:0']);
  assert.deepEqual(dead.scene.beds[0].areaPlan.areas[0].spentPlantPositions, { '1:1:0': 'dead' });
  assert.equal(dead.plant_outcome.kind, 'dead');
  for (const kind of ['picked', 'harvested', 'dead', 'finished'])
    await rejectsWith(record(dead, ['1:1:0'], kind, null, 'crop-b'), '22023');
  await db.as(owner);
  const { plant_outcome: summary } = await row('select plant_outcome from public.garden_record_summaries where id=$1', [
    harvested.id,
  ]);
  assert.deepEqual(summary, {
    kind: 'harvested',
    occurredOn: today,
    groups: [
      {
        count: 1,
        weightGrams: 350,
        crop: harvested.plant_outcome.groups[0].crop,
        areas: [{ areaId: area.id, count: 1 }],
      },
    ],
  });
  assert.deepEqual((await row('select scene from public.garden_records where id=$1', [initial.id])).scene, document);
});

test('outcome batches save backdated picking and mixed yields without rewriting earlier layouts', async () => {
  await db.as(owner);
  const { yesterday, tomorrow } = await row(`select
    to_char((now() at time zone 'UTC')-interval '1 day','YYYY-MM-DD') as yesterday,
    to_char((now() at time zone 'UTC')+interval '1 day','YYYY-MM-DD') as tomorrow`);
  const area = patternArea('alternating', { occupiedPlantPositions: ['0:0:0', '1:1:0'] });
  const document = { ...gardenDocument, beds: [{ ...bed, areaPlan: patternPlan(area) }] };
  const id = await createGarden('Outcome batches');
  await db.query('select public.share_garden($1,$2)', [id, 'editor@example.test']);
  const initial = await recordScene(id, yesterday, document);
  const groups = [
    { cropKey: 'crop-a', areas: [{ areaId: area.id, positions: ['0:0:0'] }], weightGrams: 275 },
    { cropKey: 'crop-b', areas: [{ areaId: area.id, positions: ['1:1:0'] }], weightGrams: 125 },
  ];
  const record = (layout, items, kind, date = yesterday, request = crypto.randomUUID(), notes = 'Before rain') =>
    row(`select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,'Outcome',$9)`, [
      id,
      layout.id,
      layout.version,
      request,
      date,
      bed.id,
      JSON.stringify(items),
      kind,
      notes,
    ]);

  await db.as(outsider);
  await rejectsWith(record(initial, groups, 'picked'), '42501');
  await db.as(editor);
  await rejectsWith(record(initial, groups, 'picked', tomorrow), 'P4522');
  await rejectsWith(record(initial, groups, 'dead'), '22023');
  await rejectsWith(record(initial, [], 'picked'), '22023');
  await rejectsWith(record(initial, [...groups, groups[0]], 'harvested'), '22023');
  await rejectsWith(record(initial, [groups[0], { ...groups[1], areas: groups[0].areas }], 'harvested'), '22023');
  await rejectsWith(record(initial, [{ ...groups[0], extra: true }], 'harvested'), '22023');

  const request = crypto.randomUUID();
  const picked = await record(initial, groups, 'picked', yesterday, request);
  assert.equal(picked.plant_outcome.occurredOn, yesterday);
  assert.equal(picked.record_date.toISOString().slice(0, 10), yesterday);
  assert.equal(picked.notes, 'Before rain');
  assert.deepEqual(picked.scene, document);
  assert.equal((await record(initial, groups, 'picked', yesterday, request)).id, picked.id);
  await rejectsWith(record(initial, groups, 'picked', yesterday, request, 'Different comment'), '22023');
  await rejectsWith(record(initial, groups, 'harvested'), '40001');

  const harvested = await record(picked, groups, 'harvested');
  assert.deepEqual(harvested.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions, []);
  assert.deepEqual(
    harvested.plant_outcome.groups.map((group) => [group.crop.id, group.count, group.weightGrams]),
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

test('one outcome takes plants of several areas of a bed, with one weight for each crop', async () => {
  await db.as(owner);
  const { today } = await row("select to_char(now() at time zone 'UTC','YYYY-MM-DD') as today");
  const near = patternArea('alternating', { lengthCm: 100, occupiedPlantPositions: ['0:0:0', '0:0:1', '1:1:0'] });
  const [{ crop }] = near.pattern.components;
  const far = patternArea('single', {
    id: 'far',
    yCm: 100,
    lengthCm: 100,
    pattern: { kind: 'single', crop, plantSpacingCm: 30 },
    occupiedPlantPositions: ['0:0:0', '0:0:1'],
  });
  const document = {
    ...gardenDocument,
    beds: [{ ...bed, lengthCm: 200, areaPlan: patternPlan(near, far) }],
  };
  const id = await createGarden('Several areas');
  const initial = await recordScene(id, today, document);
  const places = (...chosen) => chosen.map(([areaId, ...positions]) => ({ areaId, positions }));
  const group = (cropKey, areas, weightGrams = null) => ({ cropKey, areas, weightGrams });
  const record = (layout, groups, kind = 'harvested') =>
    row("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,$8,'Outcome','')", [
      id,
      layout.id,
      layout.version,
      crypto.randomUUID(),
      today,
      bed.id,
      JSON.stringify(groups),
      kind,
    ]);
  const occupied = ({ scene }) => scene.beds[0].areaPlan.areas.map((area) => area.occupiedPlantPositions);

  const both = places([near.id, '0:0:0'], ['far', '0:0:0', '0:0:1']);
  for (const areas of [
    [],
    places([near.id]),
    places([near.id, '0:0:0'], [near.id, '0:0:0']),
    places([near.id, '1:1:0']),
    places(['elsewhere', '0:0:0']),
    [{ areaId: 'far', positions: ['0:0:0'], count: 1 }],
    [null],
  ])
    await rejectsWith(record(initial, [group('crop-a', areas)]), '22023');

  const picked = await record(initial, [group('crop-a', both, 900)], 'picked');
  assert.deepEqual(occupied(picked), occupied(initial));
  const harvested = await record(picked, [group('crop-a', both, 900), group('crop-b', places([near.id, '1:1:0']))]);
  assert.deepEqual(occupied(harvested), [['0:0:1'], []]);
  assert.deepEqual(
    harvested.plant_outcome.groups.map(({ count, weightGrams, areas }) => [count, weightGrams, areas]),
    [
      [
        3,
        900,
        [
          { areaId: near.id, positions: ['0:0:0'], count: 1 },
          { areaId: 'far', positions: ['0:0:0', '0:0:1'], count: 2 },
        ],
      ],
      [1, null, [{ areaId: near.id, positions: ['1:1:0'], count: 1 }]],
    ],
  );
  // Plants at the end of their cycle stay in place, and can still be harvested.
  const finished = await record(harvested, [group('crop-a', places([near.id, '0:0:1']))], 'finished');
  assert.equal(finished.plant_outcome.kind, 'finished');
  assert.deepEqual(occupied(finished), [['0:0:1'], []]);
  assert.deepEqual(finished.scene.beds[0].areaPlan.areas[0].spentPlantPositions, { '0:0:1': 'finished' });
  await rejectsWith(record(finished, [group('crop-a', places([near.id, '0:0:1']))], 'picked'), '22023');
  const lifted = await record(finished, [group('crop-a', places([near.id, '0:0:1']), 400)]);
  assert.deepEqual(occupied(lifted), [[], []]);
  assert.equal('spentPlantPositions' in lifted.scene.beds[0].areaPlan.areas[0], false);
  assert.deepEqual((await row('select scene from public.garden_records where id=$1', [initial.id])).scene, document);
});

test('an outcome is recorded on its day, or on the day of the latest record when that is later', async () => {
  await db.as(owner);
  const area = patternArea('alternating', { occupiedPlantPositions: ['0:0:0', '1:1:0'] });
  const id = await createGarden('Outcomes of the past');
  const planted = await recordScene(id, '2026-04-12', {
    ...gardenDocument,
    beds: [{ ...bed, areaPlan: patternPlan(area) }],
  });
  const lose = (layout, date, cropKey, position) =>
    row("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,'dead','Loss','')", [
      id,
      layout.id,
      layout.version,
      crypto.randomUUID(),
      date,
      bed.id,
      JSON.stringify([{ cropKey, areas: [{ areaId: area.id, positions: [position] }], weightGrams: null }]),
    ]);
  const dates = (record) => [record.record_date.toISOString().slice(0, 10), record.plant_outcome.occurredOn];

  const first = await lose(planted, '2026-07-20', 'crop-a', '0:0:0');
  assert.deepEqual(dates(first), ['2026-07-20', '2026-07-20']);
  // Told late: it follows the record already there, so the plants marked there stay marked.
  const toldLate = await lose(first, '2026-06-01', 'crop-b', '1:1:0');
  assert.deepEqual(dates(toldLate), ['2026-07-20', '2026-06-01']);
  assert.deepEqual(toldLate.scene.beds[0].areaPlan.areas[0].spentPlantPositions, { '0:0:0': 'dead', '1:1:0': 'dead' });
  // Later work of the past still finds the garden as those outcomes left it.
  const next = await recordScene(id, '2026-09-05', toldLate.scene);
  assert.equal(next.record_date.toISOString().slice(0, 10), '2026-09-05');
});

test('a draft whose seedbed link points to a bed, area or crop it no longer has is refused', async () => {
  await db.as(owner);
  const link = { bedId: bed.id, areaId: cropArea.id, cropKey: cropArea.pattern.crop.id, transplantOnly: true };
  const save = (links, id = crypto.randomUUID()) =>
    row('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)', [
      garden,
      id,
      crypto.randomUUID(),
      'Stale links',
      { ...gardenDocument, seedbed: { links, manual: [] } },
    ]);
  for (const stale of [{ bedId: 'bed-gone' }, { areaId: 'area-gone' }, { cropKey: 'crop-gone' }])
    await rejectsWith(save([{ ...link, ...stale }]), '23514');
  const saved = await save([link]);
  await db.as();
  await rejectsWith(
    db.query(
      `update public.garden_drafts set document = jsonb_set(document, '{seedbed,links,0,areaId}', '"area-gone"')
        where id = $1`,
      [saved.id],
    ),
    '23514',
  );
});

// Two days ahead, so it is after today in every time zone.
const future = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

test('a seedbed loss is not dated after today in the time zone the browser sends', async () => {
  await db.as(owner);
  const adjust = (date, zone) =>
    row(`select * from public.record_garden_seedbed_adjustment($1,$2,'seedbed_loss',$3,$4,'tomato',1,'Loss','')`, [
      garden,
      crypto.randomUUID(),
      date,
      zone,
    ]);
  await rejectsWith(adjust(future, 'UTC'), 'P4522');
  await rejectsWith(adjust('2026-03-15', null), '22023');
});

test('a seedbed adjustment with a bad title, note or request id is invalid input, apart from bad quantities', async () => {
  await db.as(owner);
  const adjust = (request, title, notes, kind = 'seedbed_loss') =>
    row(`select * from public.record_garden_seedbed_adjustment($1,$2,$3,'2026-03-15','UTC','tomato',1,$4,$5)`, [
      garden,
      request,
      kind,
      title,
      notes,
    ]);
  await rejectsWith(adjust(crypto.randomUUID(), ' ', ''), '22023');
  await rejectsWith(adjust(crypto.randomUUID(), 'x'.repeat(121), ''), '22023');
  await rejectsWith(adjust(crypto.randomUUID(), 'Loss', 'x'.repeat(2001)), '22023');
  await rejectsWith(adjust(null, 'Loss', ''), '22023');
  await rejectsWith(adjust(crypto.randomUUID(), 'Loss', '', 'sowing'), 'P4502');
});
