import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import {
  activityCalls,
  base,
  baselineDate,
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
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db;
const { one, user, asService, save, record, createGarden, review, current } = activityCalls(() => db);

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

const schedule = async (draft, info, rows, request = id()) =>
  (
    await db.query('select * from public.schedule_garden_activities($1,$2,$3,$4,$5,$6,$7,$8)', [
      draft.garden_id,
      draft.id,
      draft.version,
      'UTC',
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

// The first `count` of the crop area's six positions, and a batch of them from the seedbed.
const positionsOf = (count) => ['0:0:0', '0:0:1', '0:0:2', '1:0:0', '1:0:1', '1:0:2'].slice(0, count);

const fromSeedbed = (plant, count) => ({
  cropKey: plant.id,
  source: 'seedbed',
  positions: positionsOf(count),
  seedbedCount: count,
});

const placed = (count) => [{ actual: count, positions: positionsOf(count), lost: 0, discarded: 0 }];

const done = (activity, date, request = id()) =>
  one(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true)->'activity')).*",
    [activity.garden_id, activity.id, activity.version, request, date, 'Finished'],
  );

const scene = async (activity) =>
  (await one('select scene from public.garden_records where id=$1', [activity.completion_record_id])).scene;

const completeTransplant = (activity, date, count) =>
  one(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
    [activity.garden_id, activity.id, activity.version, id(), date, '', placed(count)],
  );

const completeSeedbed = (activity, date, actual, request = id()) =>
  one(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
    [activity.garden_id, activity.id, activity.version, request, date, '', [{ actual, lost: 0, discarded: 0 }]],
  );

const recordActivity = (draft, info, row, date, { actual = null, request = id(), notes = '', confirmed = true } = {}) =>
  one(
    "select (jsonb_populate_record(null::public.garden_activities, public.record_garden_activity($1,$2,$3,'UTC',$4,$5,$6,$7,$8,$9,$10,$11)->'activity')).*",
    [
      draft.garden_id,
      draft.id,
      draft.version,
      info.baseId,
      info.baseVersion,
      request,
      row,
      date,
      notes,
      confirmed,
      actual,
    ],
  );

const revise = (
  activity,
  {
    date = activity.planned_date,
    title = activity.title,
    notes = '',
    recap = '',
    items = [],
    cancel = false,
    request = id(),
  } = {},
) =>
  one('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
    activity.garden_id,
    activity.id,
    activity.version,
    request,
    date,
    title,
    notes,
    recap,
    JSON.stringify(items),
    cancel,
  ]);

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('closing a draft requires completed work and preserves the draft and activity records', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const setClosed = (current, closed) =>
    one('select * from public.set_garden_draft_closed($1,$2,$3,$4)', [garden, current.id, current.version, closed]);
  await rejectsWith(setClosed(draft, true), 'P4523');
  const [first, second, cancelled] = await schedule(draft, await review(draft), [
    work('care'),
    work('harvest'),
    work('other'),
  ]);
  const completed = await done(first, plantingDate);
  await revise(cancelled, { date: plantingDate, cancel: true });
  await rejectsWith(setClosed(draft, true), 'P4523');
  await done(second, plantingDate);

  await user(outsider);
  try {
    await rejectsWith(setClosed(draft, true), '42501');
  } finally {
    await user(owner);
  }

  const closed = await setClosed(draft, true);
  assert.ok(closed.closed_at);
  assert.equal(closed.version, draft.version);
  assert.deepEqual(closed.document, draft.document);
  assert.deepEqual(await setClosed(draft, true), closed);
  assert.deepEqual(await one('select * from public.garden_activities where id=$1', [first.id]), completed);
  await rejectsWith(review(draft), 'P4524');
  await rejectsWith(save(garden, base, draft.id, draft.version), 'P4524');

  const reopened = await setClosed(closed, false);
  assert.equal(reopened.closed_at, null);
  assert.equal(reopened.version, draft.version);
  await review(reopened);
  const changed = await save(garden, base, reopened.id, reopened.version);
  assert.equal(Number(changed.version), Number(draft.version) + 1);
  // The work done from the version before is still in the review; the work cancelled is not.
  assert.deepEqual(
    (await review(changed)).related.map((row) => [row.type, row.status, Number(row.sourceVersion)]),
    [
      ['care', 'completed', Number(draft.version)],
      ['harvest', 'completed', Number(draft.version)],
    ],
  );
  await rejectsWith(setClosed(reopened, true), '40001');
});

test('a draft recorded without scheduling can be closed, unless work is planned or its record is deleted', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const setClosed = (current, closed) =>
    one('select * from public.set_garden_draft_closed($1,$2,$3,$4)', [garden, current.id, current.version, closed]);
  await rejectsWith(setClosed(draft, true), 'P4523');
  const recorded = await record(draft, plantingDate);
  // The list of records names the draft, so the app can offer to close it.
  const listed = await one('select source_draft_id from public.garden_record_summaries where id=$1', [recorded.id]);
  assert.equal(listed.source_draft_id, draft.id);

  // Work still planned from the draft keeps it open.
  const [planned] = await schedule(draft, await review(draft), [work('care')]);
  await rejectsWith(setClosed(draft, true), 'P4523');
  await revise(planned, { date: plantingDate, cancel: true });
  const closed = await setClosed(draft, true);
  assert.ok(closed.closed_at);
  assert.equal(closed.version, draft.version);

  // With its record deleted, nothing from the draft is recorded any more.
  await setClosed(closed, false);
  await db.query('select public.delete_garden_record($1,$2,$3,$4)', [garden, recorded.id, recorded.version, id()]);
  await rejectsWith(setClosed(draft, true), 'P4523');
});

// The planner pairs each row it sent with the activity at the same place in the answer.
test('scheduled activities come back in the order their rows were sent', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const sent = [work('other', '2026-05-01'), work('care', '2026-03-20'), work('harvest', '2026-04-01')];
  const activities = await schedule(draft, await review(draft), sent);
  assert.deepEqual(
    activities.map((activity) => [activity.activity_type, activity.planned_date.toISOString().slice(0, 10)]),
    sent.map((row) => [row.activityType, row.plannedDate]),
  );
});

test('a refused schedule says which of its rows was refused', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const info = await review(draft);
  const refusal = (rows) =>
    schedule(draft, info, rows).then(
      () => assert.fail('the schedule was accepted'),
      ({ code, detail }) => [code, detail],
    );
  assert.deepEqual(await refusal([work('care'), work('harvest'), { ...work('other'), title: ' ' }]), [
    '22023',
    'activity 3',
  ]);
  // A date that is none, which no check words, keeps its own code.
  assert.deepEqual(await refusal([work('care'), work('other', 'soon')]), ['22007', 'activity 2']);
  await rejectsWith(schedule({ ...draft, version: draft.version + 1 }, info, [work('care')]), '40001');
});

test('the review names the bed of an activity, also one the draft no longer has', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  await schedule(draft, await review(draft), [work('care')]);
  const without = await save(garden, { ...base, beds: [] }, draft.id, draft.version);
  assert.equal((await review(without)).related[0].bedName, bed.name);
});

test('the planner works out today from the time zone it is sent', async () => {
  const garden = await createGarden();
  const baseline = await one('select id from public.garden_records where garden_id=$1', [garden]);
  // Kiritimati is always a day or two ahead of Pago Pago: its today is Pago Pago's future.
  const ahead = 'Pacific/Kiritimati';
  const behind = 'Pacific/Pago_Pago';
  const moved = await save(garden, { ...base, beds: [{ ...bed, yCm: 100 }] });
  const recorded = await one(
    "select * from public.record_garden_draft($1,$2,$3,$4,$5,(now() at time zone $6)::date,'Moved','',null,$6)",
    [garden, moved.id, moved.version, id(), id(), ahead],
  );
  const draft = await save(garden, base);
  const reviewIn = async (zone) =>
    (
      await one(
        `select public.review_garden_draft(p_garden_id => $1, p_draft_id => $2, p_version => $3,
            p_time_zone => $4) as info`,
        [garden, draft.id, draft.version, zone],
      )
    ).info;
  await rejectsWith(reviewIn(null), '22023');
  const early = await reviewIn(behind);
  assert.equal(early.baseId, baseline.id);
  const late = await reviewIn(ahead);
  assert.equal(late.baseId, recorded.id);

  const scheduleIn = (zone, info) =>
    db.query(
      `select * from public.schedule_garden_activities(p_garden_id => $1, p_draft_id => $2, p_version => $3,
          p_time_zone => $4, p_seen_record_id => $5, p_seen_record_version => $6, p_request_id => $7, p_activities => $8)`,
      [garden, draft.id, draft.version, zone, info.baseId, info.baseVersion, id(), [work('care', '2026-03-20')]],
    );
  await rejectsWith(scheduleIn(null, early), '22023');
  await rejectsWith(scheduleIn(ahead, early), '40001');
  assert.equal((await scheduleIn(behind, early)).rows.length, 1);

  const recordIn = (zone, info) =>
    one(
      `select (jsonb_populate_record(null::public.garden_activities, public.record_garden_activity(p_garden_id => $1, p_draft_id => $2, p_version => $3,
          p_time_zone => $4, p_seen_record_id => $5, p_seen_record_version => $6, p_request_id => $7, p_activity => $8,
          p_completed_date => (now() at time zone $4)::date, p_notes => '', p_confirmed => true, p_actual => null)->'activity')).*`,
      [garden, draft.id, draft.version, zone, info.baseId, info.baseVersion, id(), work('care')],
    );
  await rejectsWith(recordIn(behind, late), '40001');
  assert.equal((await recordIn(ahead, late)).status, 'completed');
});

test('mulch estimate settings are validated and respect catalogue permissions', async () => {
  await db.as(null);
  await db.query("update public.mulch_types set estimate_mode='bulk', default_depth_cm=5 where name='paglia'");
  await db.query("update public.mulch_types set estimate_mode='sheet' where name='cartone'");
  await user(owner);
  assert.equal(
    (await db.query("update public.mulch_types set default_depth_cm=7 where name='paglia'")).affectedRows,
    0,
  );
  await db.as(null);
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [owner]);
  await user(owner);
  try {
    await rejectsWith(db.query("update public.mulch_types set default_depth_cm=5 where name='cartone'"), '23514');
    const updated = await one(
      "update public.mulch_types set default_depth_cm=7 where name='paglia' returning default_depth_cm",
    );
    assert.equal(Number(updated.default_depth_cm), 7);
  } finally {
    await db.as(null);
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
    await rejectsWith(save(garden, layout([{ ...cropArea, mulch: [bad] }])), '23514');
  }
  // A material with no estimate mode is measured as bulk, whatever it is called.
  const unset = [{ ...layer, material: { ...layer.material, name: 'cartone' }, depthCm: 2 }];
  assert.deepEqual(
    (await save(garden, layout([{ ...cropArea, mulch: unset }]))).document.beds[0].areaPlan.areas[0].mulch,
    unset,
  );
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
  assert.equal(plant.area_number, 1, 'the new area is left of its neighbour');
  assert.equal(plant.area_id, cropArea.id);
  assert.deepEqual(
    (await schedule(draft, info, rows, request)).map((activity) => activity.id),
    [prepare.id, plant.id, mulch.id, care.id],
  );
  await rejectsWith(schedule(draft, info, [work('other')], request), '22023');
  await rejectsWith(db.query('select 1 from public.garden_activity_receipts'), '42501');
  assert.equal(
    Number((await one('select count(*) from public.garden_activities where garden_id=$1', [garden])).count),
    4,
  );
  await rejectsWith(schedule(draft, info, rows), 'P4513');
  assert.equal((await review(draft)).related.length, 4);
  await rejectsWith(done(plant, plantingDate), 'P4510');
  const corrected = await save(garden, layout([neighbour]), draft.id, draft.version);
  await rejectsWith(schedule(draft, info, [work('other')]), '40001');
  await db.query('select public.delete_garden_draft($1,$2,$3)', [garden, draft.id, corrected.version]);
  const area = (document, areaId) => document.beds[0].areaPlan.areas.find((area) => area.id === areaId);
  const prepared = await scene(await done(prepare, '2026-03-02'));
  assert.equal(area(prepared, cropArea.id).kind, 'unplanted');
  assert.deepEqual(area(prepared, cropArea.id).mulch, []);
  assert.ok((await save(garden, prepared)).document.beds[0].areaPlan.areas.some((area) => area.prepared));
  const plantRequest = id();
  const plantedActivity = await done(plant, plantingDate, plantRequest);
  assert.deepEqual(await done(plant, plantingDate, plantRequest), plantedActivity);
  await rejectsWith(done(plant, mulchDate, plantRequest), '22023');
  await rejectsWith(done(plant, plantingDate), '40001');
  await rejectsWith(done({ ...plant, id: id() }, plantingDate), 'P0002');
  await rejectsWith(
    one(
      "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,false)->'activity')).*",
      [garden, mulch.id, mulch.version, id(), mulchDate, ''],
    ),
    '22023',
  );
  assert.equal(
    Number(
      (
        await one('select count(*) from public.garden_records where garden_id=$1 and activity_planned_date=$2', [
          garden,
          plantingDate,
        ])
      ).count,
    ),
    1,
  );
  const planted = await scene(plantedActivity);
  assert.deepEqual(area(planted, cropArea.id).pattern, cropArea.pattern);
  assert.deepEqual(area(planted, cropArea.id).mulch, []);
  const mulched = await scene(await done(mulch, mulchDate));
  assert.deepEqual(area(mulched, cropArea.id).mulch, layers);
  assert.deepEqual(area(mulched, neighbour.id), neighbour);
  const logged = await done(care, plantingDate);
  assert.equal(logged.status, 'completed');
  assert.equal(logged.completion_record_id, null);
  const { subscription } = await one(
    "select public.save_garden_calendar_subscription($1,null,array['completed'],array['care','other']) as subscription",
    [garden],
  );
  await asService();
  try {
    const { feed } = await one('select public.read_garden_calendar_feed($1) as feed', [subscription.feedId]);
    assert.ok(feed.events.some((event) => event.id.startsWith('event-') && event.title === 'Recorded'));
    assert.ok(feed.events.some((event) => event.id === 'task-' + logged.id && event.day === plantingDate));
  } finally {
    await user(owner);
  }
});

test('completing an activity after its area changed under it is refused and leaves the activity planned', async () => {
  const garden = await createGarden(layout([cropArea]));
  const draft = await save(garden, layout([{ ...cropArea, mulch: [] }]));
  const [unmulch] = await schedule(draft, await review(draft), [work('mulch', mulchDate, areaScope)]);
  // Meanwhile the area is recorded with other mulch than the activity expects to remove.
  const chips = [{ id: 'chips-layer', material: { id: 'chips', name: 'Wood chips', version: 1, notes: '' } }];
  await record(await save(garden, layout([{ ...cropArea, mulch: chips }])), plantingDate);
  await rejectsWith(done(unmulch, mulchDate), 'P4510');
  assert.equal((await one('select status from public.garden_activities where id=$1', [unmulch.id])).status, 'planned');
});

test('an activity scoped to an area always has the area’s number', async () => {
  const garden = await createGarden(layout([cropArea]));
  const draft = await save(garden, layout([{ ...cropArea, mulch: [] }]));
  const [unmulch] = await schedule(draft, await review(draft), [work('mulch', mulchDate, areaScope)]);
  await db.as();
  try {
    await db.query('update public.garden_activities set area_number = null where id=$1', [unmulch.id]);
    const { area_number: number } = await one('select area_number from public.garden_activities where id=$1', [
      unmulch.id,
    ]);
    assert.equal(number, 1);
  } finally {
    await user(owner);
  }
});

// A garden whose prepared area is drafted with a crop to transplant from outside.
const transplantDraft = async () => {
  const { pattern } = cropArea;
  const garden = await createGarden(layout([clearedGround(cropArea)]));
  const links = [{ bedId: bed.id, areaId: cropArea.id, cropKey: pattern.crop.id, transplantOnly: true }];
  const draft = await save(garden, layout([cropArea], { seedbed: { links, manual: [] } }));
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 6 };
  const seedbedLines = [{ crop: pattern.crop, planned: 6, buffer: 0, sources: [source] }];
  const batch = { positions: ['0:0:0'], cropKey: pattern.crop.id, source: 'external', seedbedCount: 0 };
  const scheduleBatch = async (value) =>
    schedule(draft, await review(draft), [
      work('transplant', plantingDate, { ...areaScope, seedbedLines, transplantBatch: value }),
    ]);
  return { garden, batch, seedbedLines, scheduleBatch };
};

// A transplant batch is scheduled, then a different crop is recorded in its area.
const transplantAfterOtherCrop = async () => {
  const { garden, batch, scheduleBatch } = await transplantDraft();
  const [transplant] = await scheduleBatch(batch);
  const otherCrop = { ...cropArea.pattern, crop: { ...cropArea.pattern.crop, id: 'other-crop', name: 'Other crop' } };
  await record(await save(garden, layout([{ ...cropArea, pattern: otherCrop }])), '2026-03-02');
  return { garden, transplant, batch };
};

test('a transplant batch without whole seedling counts, positions or a seedling source cannot be scheduled', async () => {
  const { garden, batch, scheduleBatch } = await transplantDraft();
  const withoutCount = { positions: batch.positions, cropKey: batch.cropKey };
  for (const [value, code] of [
    [{ ...batch, seedbedCount: 'none' }, 'P4525'],
    [{ ...batch, seedbedCount: 1.5 }, 'P4525'],
    [{ ...withoutCount, source: 'garden-centre' }, 'P4525'],
    [{ ...batch, positions: [] }, 'P4525'],
    [{ ...batch, sowingBatchId: null }, 'P4502'],
  ]) {
    await rejectsWith(scheduleBatch(value), code);
  }
  assert.equal(
    (await one('select count(*)::int as n from public.garden_activities where garden_id=$1', [garden])).n,
    0,
  );
});

test('a seedbed line naming its source bed with more characters than a bed name has cannot be scheduled', async () => {
  const { pattern } = cropArea;
  const garden = await createGarden(layout([clearedGround(cropArea)]));
  const links = [{ bedId: bed.id, areaId: cropArea.id, cropKey: pattern.crop.id, transplantOnly: true }];
  const draft = await save(garden, layout([cropArea], { seedbed: { links, manual: [] } }));
  const batch = { positions: ['0:0:0'], cropKey: pattern.crop.id, source: 'external', seedbedCount: 0 };
  const scheduleFrom = async (bedName) => {
    const source = { bedId: bed.id, areaId: cropArea.id, bedName, areaNumber: 1, count: 6 };
    const seedbedLines = [{ crop: pattern.crop, planned: 6, buffer: 0, sources: [source] }];
    return schedule(draft, await review(draft), [
      work('transplant', plantingDate, { ...areaScope, seedbedLines, transplantBatch: batch }),
    ]);
  };
  await rejectsWith(scheduleFrom('x'.repeat(101)), 'P4502');
  assert.equal((await scheduleFrom('x'.repeat(100))).length, 1);
});

test('a transplant cannot be completed without its planted positions or with a broken seedling count', async () => {
  const { garden, batch, scheduleBatch } = await transplantDraft();
  const [transplant] = await scheduleBatch(batch);
  const planted = { actual: 1, positions: batch.positions, lost: 0, discarded: 0 };
  for (const given of [
    [planted, planted],
    [{ ...planted, seedbedCount: 'one' }],
    [{ ...planted, seedbedCount: 0.5 }],
  ]) {
    await rejectsWith(
      one(
        "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
        [garden, transplant.id, transplant.version, id(), plantingDate, '', given],
      ),
      'P4525',
    );
  }
  assert.equal(
    (await one('select status from public.garden_activities where id=$1', [transplant.id])).status,
    'planned',
  );
});

test('positions already transplanted cannot be scheduled again', async () => {
  const { garden, batch, scheduleBatch } = await transplantDraft();
  const [first] = await scheduleBatch(batch);
  await one(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
    [
      garden,
      first.id,
      first.version,
      id(),
      plantingDate,
      '',
      [{ actual: 1, positions: batch.positions, lost: 0, discarded: 0 }],
    ],
  );
  await rejectsWith(scheduleBatch({ ...batch, positions: ['0:0:0', '0:0:1'] }), 'P4513');
  assert.equal(
    (
      await one("select count(*)::int as n from public.garden_activities where garden_id=$1 and status='planned'", [
        garden,
      ])
    ).n,
    0,
  );
});

test('the rest of a partly transplanted area cannot be scheduled with a different row layout', async () => {
  const { garden, batch, seedbedLines, scheduleBatch } = await transplantDraft();
  const [first] = await scheduleBatch(batch);
  await one(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
    [
      garden,
      first.id,
      first.version,
      id(),
      plantingDate,
      '',
      [{ actual: 1, positions: batch.positions, lost: 0, discarded: 0 }],
    ],
  );
  const links = [{ bedId: bed.id, areaId: cropArea.id, cropKey: batch.cropKey, transplantOnly: true }];
  const wider = await save(garden, layout([{ ...cropArea, rowSpacingCm: 50 }], { seedbed: { links, manual: [] } }));
  await rejectsWith(
    schedule(wider, await review(wider), [
      work('transplant', mulchDate, {
        ...areaScope,
        seedbedLines,
        transplantBatch: { ...batch, positions: ['0:0:1'] },
      }),
    ]),
    'P4510',
  );
});

test('another crop is transplanted into an area once every plant of the last one is gone, not before', async () => {
  const oldCrop = { ...cropArea.pattern, crop: { ...cropArea.pattern.crop, id: 'old-crop', name: 'Old crop' } };
  const plant = cropArea.pattern.crop;
  const links = [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }];
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 6 };
  const batch = work('transplant', plantingDate, {
    ...areaScope,
    seedbedLines: [{ crop: plant, planned: 6, buffer: 0, sources: [source] }],
    transplantBatch: { cropKey: plant.id, positions: positionsOf(4), seedbedCount: 0 },
  });
  const replant = async (standing) => {
    const garden = await createGarden(layout([{ ...cropArea, pattern: oldCrop, occupiedPlantPositions: standing }]));
    const draft = await save(garden, layout([cropArea], { seedbed: { links, manual: [] } }));
    return schedule(draft, await review(draft), [batch]);
  };
  await rejectsWith(replant(['0:0:0']), 'P4510');
  const [transplant] = await replant([]);
  const [area] = (await scene(await completeTransplant(transplant, plantingDate, 4))).beds[0].areaPlan.areas;
  assert.equal(area.pattern.crop.id, plant.id);
  assert.deepEqual(area.occupiedPlantPositions, positionsOf(4));
});

test('revising a transplant after another crop was recorded in its area is refused and keeps the batch', async () => {
  const { garden, transplant, batch } = await transplantAfterOtherCrop();
  await rejectsWith(
    one('select * from public.revise_garden_transplant($1,$2,$3,$4,$5,$6)', [
      garden,
      transplant.id,
      transplant.version,
      id(),
      plantingDate,
      { ...batch, positions: ['0:0:0', '0:0:1'] },
    ]),
    'P4510',
  );
  const kept = await one('select version, activity_changes from public.garden_activities where id=$1', [transplant.id]);
  assert.equal(kept.version, transplant.version);
  assert.deepEqual(kept.activity_changes[0].transplantBatch, batch);
});

test('completing a transplant after another crop was recorded in its area is refused and leaves it planned', async () => {
  const { garden, transplant } = await transplantAfterOtherCrop();
  await rejectsWith(
    one(
      "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
      [
        garden,
        transplant.id,
        transplant.version,
        id(),
        plantingDate,
        '',
        [{ actual: 1, positions: ['0:0:0'], lost: 0, discarded: 0 }],
      ],
    ),
    'P4510',
  );
  assert.equal(
    (await one('select status from public.garden_activities where id=$1', [transplant.id])).status,
    'planned',
  );
});

test('recording one draft activity atomically applies only its change and retries return the same activity', async () => {
  const garden = await createGarden(layout([neighbour]));
  const draft = await save(garden, layout([neighbour, cropArea]));
  const initial = await review(draft);
  const planting = work('planting', '', areaScope);
  await rejectsWith(recordActivity(draft, initial, planting, plantingDate), 'P4510');
  assert.deepEqual((await review(draft)).related, []);
  await rejectsWith(
    recordActivity(draft, initial, work('layout', '', areaScope), plantingDate, { confirmed: false }),
    '22023',
  );
  await rejectsWith(recordActivity(draft, initial, work('layout', '', areaScope), '9999-12-31'), 'P4522');
  await user(outsider);
  try {
    await rejectsWith(recordActivity(draft, initial, work('layout', '', areaScope), plantingDate), '42501');
  } finally {
    await user(owner);
  }

  const prepared = await recordActivity(draft, initial, work('layout', '', areaScope), '2026-03-02');
  assert.equal(prepared.status, 'completed');
  assert.equal(
    (await scene(prepared)).beds[0].areaPlan.areas.find((area) => area.id === cropArea.id).kind,
    'unplanted',
  );
  await rejectsWith(recordActivity(draft, initial, planting, plantingDate), '40001');

  const next = await review(draft);
  const request = id();
  const planted = await recordActivity(draft, next, planting, plantingDate, { request, notes: 'Watered' });
  const areas = (await scene(planted)).beds[0].areaPlan.areas;
  assert.deepEqual(areas.find((area) => area.id === cropArea.id).pattern, cropArea.pattern);
  assert.deepEqual(areas.find((area) => area.id === cropArea.id).mulch, []);
  assert.deepEqual(await recordActivity(draft, next, planting, plantingDate, { request, notes: 'Watered' }), planted);
  await rejectsWith(
    recordActivity(draft, next, planting, plantingDate, { request, notes: 'Different notes' }),
    '22023',
  );
  const done = [
    ['layout', 'completed'],
    ['planting', 'completed'],
  ];
  const finished = async (source) =>
    (await review(source)).related
      .filter((row) => row.status === 'completed')
      .map((row) => [row.type, row.status])
      .sort();
  assert.deepEqual(await finished(draft), done);
  const [mulch] = await schedule(draft, await review(draft), [work('mulch', mulchDate, areaScope)]);
  assert.equal(mulch.status, 'planned');
  const edited = await save(garden, layout([neighbour, cropArea]), draft.id, draft.version);
  assert.deepEqual(await finished(edited), done, 'a preparation done stays known, so its ground is not fed twice');
});

const recordTogether = async (draft, info, items, date, { request = id(), confirmed = true } = {}) =>
  (
    await db.query("select * from public.record_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7,$8,$9)", [
      draft.garden_id,
      draft.id,
      draft.version,
      info.baseId,
      info.baseVersion,
      request,
      JSON.stringify(items),
      date,
      confirmed,
    ])
  ).rows;

const countOf = async (table, garden) =>
  Number((await one(`select count(*) from public.${table} where garden_id=$1`, [garden])).count);

test('several activities are recorded together on one past day, in the order given, each with its record', async () => {
  const garden = await createGarden(layout([neighbour]));
  const draft = await save(garden, layout([neighbour, cropArea]));
  const [planned] = await schedule(draft, await review(draft), [work('mulch', today, areaScope)]);
  const info = await review(draft);
  const items = [
    work('layout', '', areaScope),
    work('planting', '', areaScope),
    { activityId: planned.id },
    work('care', '', areaScope),
  ];
  const request = id();
  const recorded = await recordTogether(draft, info, items, plantingDate, { request });
  assert.deepEqual(
    recorded.map((row) => [row.activity_type, row.status, row.completed_date.toISOString().slice(0, 10)]),
    ['layout', 'planting', 'mulch', 'care'].map((type) => [type, 'completed', plantingDate]),
  );
  assert.equal(recorded[2].id, planned.id);
  assert.equal(new Set(recorded.slice(0, 3).map((row) => row.completion_record_id)).size, 3);
  assert.equal(recorded[3].completion_record_id, null);
  const area = (await scene(recorded[2])).beds[0].areaPlan.areas.find((value) => value.id === cropArea.id);
  assert.deepEqual([area.pattern, area.mulch], [cropArea.pattern, layers]);
  assert.deepEqual((await review(draft)).proposals, []);

  const records = await countOf('garden_records', garden);
  assert.deepEqual(await recordTogether(draft, info, items, plantingDate, { request }), recorded);
  assert.equal(await countOf('garden_records', garden), records);
  await rejectsWith(recordTogether(draft, info, items, mulchDate, { request }), '22023');
});

test('mulch without an area is that of every area of the bed, recorded together with what grows there', async () => {
  const garden = await createGarden(layout([neighbour]));
  const straw = [{ ...layers[0], id: 'straw-neighbour' }];
  const draft = await save(garden, layout([{ ...neighbour, mulch: straw }, cropArea]));
  const info = await review(draft);
  assert.equal(info.proposals.filter(({ type }) => type === 'mulch').length, 2);
  const items = [work('layout', '', areaScope), work('planting', '', areaScope), work('mulch', '')];
  const [, , mulch] = await recordTogether(draft, info, items, plantingDate);
  assert.equal(mulch.area_id, null);
  assert.deepEqual(
    new Map((await scene(mulch)).beds[0].areaPlan.areas.map((area) => [area.id, area.mulch])),
    new Map([
      [neighbour.id, straw],
      [cropArea.id, layers],
    ]),
  );
  assert.deepEqual((await review(draft)).proposals, []);
});

test('when one of several activities is refused none is recorded, and the refusal names it', async () => {
  const garden = await createGarden(layout([neighbour]));
  const draft = await save(garden, layout([neighbour, cropArea]));
  const [planned] = await schedule(draft, await review(draft), [work('mulch', today, areaScope)]);
  const info = await review(draft);
  const layoutRow = work('layout', '', areaScope);
  const planting = work('planting', '', areaScope);
  const before = await countOf('garden_records', garden);
  const refused = (code, position) => (problem) => problem.code === code && problem.detail === `activity ${position}`;

  // The plants before their area, the same activity twice, one that is not there, and one that asks for quantities.
  await assert.rejects(recordTogether(draft, info, [planting, layoutRow], plantingDate), refused('P4510', 1));
  await assert.rejects(recordTogether(draft, info, [layoutRow, planting, planting], plantingDate), refused('P4513', 3));
  await assert.rejects(
    recordTogether(draft, info, [layoutRow, { activityId: id() }], plantingDate),
    refused('40001', 2),
  );
  await assert.rejects(
    recordTogether(draft, info, [layoutRow, planting, { activityId: planned.id }, { activityId: planned.id }], today),
    refused('40001', 4),
  );
  await assert.rejects(recordTogether(draft, info, [layoutRow], '2026-02-20'), refused('P4512', 1));
  await rejectsWith(recordTogether(draft, info, [layoutRow], '9999-12-31'), 'P4522');
  await rejectsWith(recordTogether(draft, info, [layoutRow], plantingDate, { confirmed: false }), '22023');
  await rejectsWith(recordTogether(draft, info, [], plantingDate), '22023');
  await rejectsWith(
    recordTogether(draft, { ...info, baseVersion: info.baseVersion + 1 }, [{ activityId: planned.id }], today),
    '40001',
  );
  await user(outsider);
  try {
    await rejectsWith(recordTogether(draft, info, [layoutRow], plantingDate), '42501');
  } finally {
    await user(owner);
  }

  assert.equal(await countOf('garden_records', garden), before);
  assert.deepEqual(
    (await review(draft)).related.map((row) => [row.id, row.status]),
    [[planned.id, 'planned']],
  );
});

test('direct seedbed recording rolls back missing stock and invalid quantities before advancing the ledger', async () => {
  const cleared = clearedGround({ ...cropArea, mulch: [] });
  const garden = await createGarden(layout([cleared, neighbour]));
  const plant = cropArea.pattern.crop;
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [],
      },
    }),
  );
  const seedbedLines = [
    {
      crop: plant,
      planned: 4,
      buffer: 0,
      sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 }],
    },
  ];
  const sowing = work('seedbed_sowing', '', { bedId: '', seedbedLines });
  const transplant = work('transplant', '', { ...areaScope, seedbedLines, transplantBatch: fromSeedbed(plant, 4) });
  const initial = await review(draft);
  const quantities = (actual) => [{ actual, lost: 0, discarded: 0 }];
  await rejectsWith(recordActivity(draft, initial, sowing, '2026-03-02', { actual: quantities(0) }), 'P4502');
  await rejectsWith(recordActivity(draft, initial, transplant, plantingDate, { actual: placed(4) }), 'P4501');
  assert.deepEqual((await review(draft)).related, []);
  assert.equal(await one('select id from public.garden_seedbed_events where garden_id=$1', [garden]), undefined);
  const sown = await recordActivity(draft, initial, sowing, '2026-03-02', { actual: quantities(4) });
  assert.equal(sown.completion_record_id, null);
  const next = await review(draft);
  const request = id();
  const moved = await recordActivity(draft, next, transplant, plantingDate, { actual: placed(3), request });
  assert.equal((await scene(moved)).beds[0].areaPlan.areas[0].kind, 'rows');
  assert.deepEqual(await recordActivity(draft, next, transplant, plantingDate, { actual: placed(3), request }), moved);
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
  await rejectsWith(schedule(draft, info, [work('care'), work('layout', plantingDate, areaScope)]), 'P4511');
  assert.equal(
    Number((await one('select count(*) from public.garden_activities where garden_id=$1', [garden])).count),
    0,
  );
  const [swap] = await schedule(draft, info, [work('layout')]);
  await record(await save(garden, original), mulchDate);
  await rejectsWith(done(swap, plantingDate), 'P4512');
  await rejectsWith(schedule(draft, info, [work('other')]), '40001');
  assert.equal((await one('select status from public.garden_activities where id=$1', [swap.id])).status, 'planned');
  const moved = await scene(await done(swap, mulchDate));
  assert.deepEqual(
    moved.beds[0].areaPlan.areas.map((area) => [area.id, area.xCm]),
    [
      [neighbour.id, 0],
      [cropArea.id, 125],
    ],
    'the areas are numbered by where they are now',
  );
});

test('the seedbed ledger and scoped transplant advance together', async () => {
  const garden = await createGarden(layout([clearedGround({ ...cropArea, mulch: [] }), neighbour]));
  const plant = cropArea.pattern.crop;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [],
      },
    }),
  );
  const info = await review(draft);
  const [sow, transplant] = await schedule(draft, info, [
    work('seedbed_sowing', '2026-03-02', {
      bedId: '',
      seedbedLines: [{ crop: plant, planned: 4, buffer: 0, sources: [source] }],
    }),
    work('transplant', plantingDate, {
      ...areaScope,
      seedbedLines: [{ crop: plant, planned: 4, buffer: 0, sources: [source] }],
      transplantBatch: fromSeedbed(plant, 4),
    }),
  ]);
  await rejectsWith(completeTransplant(transplant, plantingDate, 4), 'P4501');
  assert.equal(
    (await one('select status from public.garden_activities where id=$1', [transplant.id])).status,
    'planned',
  );
  assert.equal((await completeSeedbed(sow, '2026-03-02', 4)).completion_record_id, null);
  const transplanted = await completeTransplant(transplant, plantingDate, 3);
  const areas = (await scene(transplanted)).beds[0].areaPlan.areas;
  assert.equal(areas[0].kind, 'rows');
  assert.deepEqual(areas[0].mulch, []);
  assert.deepEqual(areas[1], neighbour);
  const event = await one('select changes from public.garden_seedbed_events where activity_id=$1', [transplant.id]);
  assert.equal(event.changes[0].transplanted, 3);
});

test('a transplant batch says how many seedlings come from the seedbed', async () => {
  const { pattern } = cropArea;
  const plant = pattern.crop;
  const garden = await createGarden(layout([clearedGround(cropArea), neighbour]));
  const destination = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 2 };
  const seedbedLines = [{ crop: plant, planned: 2, buffer: 0, sources: [destination] }];
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [],
      },
    }),
  );
  for (const source of ['seedbed', 'external'])
    await rejectsWith(
      schedule(draft, await review(draft), [
        work('transplant', plantingDate, {
          ...areaScope,
          seedbedLines,
          transplantBatch: { cropKey: plant.id, positions: positionsOf(2), source },
        }),
      ]),
      'P4525',
    );
});

test('twenty transplant positions can be assigned and recorded over several visits', async () => {
  const area = { ...cropArea, lengthCm: 125, rowCount: 5 };
  const { pattern } = area;
  const plant = pattern.crop;
  const garden = await createGarden(layout([clearedGround(area), neighbour]));
  const destination = { bedId: bed.id, areaId: area.id, bedName: bed.name, areaNumber: 1, count: 20 };
  const seedbedLines = [{ crop: plant, planned: 20, buffer: 0, sources: [destination] }];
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
      seedbedLines,
      transplantBatch: { cropKey: plant.id, positions, seedbedCount: source === 'seedbed' ? positions.length : 0 },
    });
  const actual = (positions) => [{ actual: positions.length, positions, lost: 0, discarded: 0 }];
  const complete = (activity, date, positions, request = id()) =>
    one(
      "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
      [garden, activity.id, activity.version, request, date, '', actual(positions)],
    );
  const info = await review(draft);
  await rejectsWith(schedule(draft, info, [batch(['0:0:20'])]), 'P4525');
  await rejectsWith(schedule(draft, info, [batch([positions[0], positions[0]])]), 'P4525');
  const [monday] = await schedule(draft, info, [batch(positions.slice(0, 8))]);
  assert.equal(monday.seedbed_lines[0].planned, 8);
  const otherDraft = await save(garden, document);
  assert.deepEqual(
    (await review(otherDraft)).transplantReservations.map((row) => row.id),
    [monday.id],
  );
  await rejectsWith(schedule(otherDraft, await review(otherDraft), [batch(positions.slice(7, 9), mulchDate)]), 'P4513');
  const [thursday] = await schedule(draft, await review(draft), [batch(positions.slice(8), mulchDate)]);
  await rejectsWith(complete(monday, plantingDate, positions.slice(7, 9)), 'P4525');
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
  const [cancelled] = await schedule(draft, await review(draft), [batch(positions.slice(6, 8))]);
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
  const { pattern } = cropArea;
  const plant = pattern.crop;
  const garden = await createGarden(layout([clearedGround(cropArea), neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [],
      },
    }),
  );
  const seedbedLines = [
    {
      crop: plant,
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
    work('transplant', date, { ...areaScope, seedbedLines, transplantBatch: value });
  const info = await review(draft);
  await recordActivity(draft, info, work('seedbed_sowing', '', { bedId: '', seedbedLines }), '2026-03-02', {
    actual: [{ actual: 6, lost: 0, discarded: 0 }],
  });
  const [monday, thursday] = await schedule(draft, await review(draft), [
    transplant(batch(['0:0:0', '0:0:1'], 1)),
    transplant(batch(['1:0:0', '1:0:1'], 0), mulchDate),
  ]);
  await rejectsWith(schedule(draft, await review(draft), [transplant(batch(['0:0:2'], 0))]), 'P4526');
  const reviseBatch = (value, request = id()) =>
    one('select * from public.revise_garden_transplant($1,$2,$3,$4,$5,$6)', [
      garden,
      monday.id,
      monday.version,
      request,
      plantingDate,
      value,
    ]);
  await rejectsWith(reviseBatch(batch(['1:0:0'], 1)), 'P4513');
  await rejectsWith(reviseBatch(batch(['0:0:0'], 2)), 'P4525');
  const pairing = batch(['0:0:0', '0:0:1', '0:0:2'], 2);
  const request = id();
  const updated = await reviseBatch(pairing, request);
  assert.equal(updated.id, monday.id);
  assert.equal(updated.version, monday.version + 1);
  assert.deepEqual(updated.activity_changes[0].transplantBatch, pairing);
  assert.deepEqual(await reviseBatch(pairing, request), updated);
  await rejectsWith(reviseBatch(batch(['0:0:0', '0:0:1'], 2), request), '22023');
  await rejectsWith(reviseBatch(pairing), '40001');
  const complete = (actual) =>
    one(
      "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
      [garden, updated.id, updated.version, id(), plantingDate, '', [actual]],
    );
  const actual = { actual: 2, positions: ['0:0:0', '0:0:2'], lost: 0, discarded: 0 };
  await rejectsWith(complete(actual), 'P4525');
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
  const { pattern } = cropArea;
  const plant = pattern.crop;
  const garden = await createGarden(layout([clearedGround(cropArea), neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [{ crop: plant, seeds: 3 }],
      },
    }),
  );
  const line = {
    crop: plant,
    planned: 2,
    buffer: 0,
    sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 2 }],
  };
  const firstBatch = id(),
    secondBatch = id();
  const sow = (date, sowingBatchId) => work('seedbed_sowing', date, { bedId: '', seedbedLines: [line], sowingBatchId });
  const transplant = (date, positions, sowingBatchId) =>
    work('transplant', date, {
      ...areaScope,
      seedbedLines: [line],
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
    [first, second].map((activity) => activity.sowing_batch_id),
    [firstBatch, secondBatch],
  );
  assert.deepEqual(
    [monday, thursday].map((activity) => activity.activity_changes[0].transplantBatch.sowingBatchId),
    [firstBatch, secondBatch],
  );
  await rejectsWith(schedule(draft, await review(draft), [sow('2026-03-02', id())]), 'P4513');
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

test("a dated sowing batch's own seed buffer is a whole number, zero or more", async () => {
  const { pattern } = cropArea;
  const plant = pattern.crop;
  const garden = await createGarden(layout([clearedGround(cropArea), neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [{ crop: plant, seeds: 3 }],
      },
    }),
  );
  const sow = (buffer) =>
    work('seedbed_sowing', '2026-03-01', {
      bedId: '',
      sowingBatchId: id(),
      seedbedLines: [
        {
          crop: plant,
          planned: 2 + buffer,
          buffer,
          sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 2 }],
        },
      ],
    });
  await rejectsWith(schedule(draft, await review(draft), [sow(-1)]), 'P4502');
  await rejectsWith(schedule(draft, await review(draft), [sow(0.5)]), 'P4502');
  // The batch's buffer need not be the draft's manual seeds.
  assert.equal((await schedule(draft, await review(draft), [sow(5)])).length, 1);
});

test('a sowing batch id already used, even by a cancelled sowing, is refused as already planned', async () => {
  const { pattern } = cropArea;
  const plant = pattern.crop;
  const garden = await createGarden(layout([clearedGround(cropArea), neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [{ crop: plant, seeds: 3 }],
      },
    }),
  );
  const line = {
    crop: plant,
    planned: 2,
    buffer: 0,
    sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 2 }],
  };
  const sow = (date, sowingBatchId) => work('seedbed_sowing', date, { bedId: '', seedbedLines: [line], sowingBatchId });
  const batch = id();
  const [sowing] = await schedule(draft, await review(draft), [sow('2026-03-01', batch)]);
  // The same batch on another date, and twice in one request.
  await rejectsWith(schedule(draft, await review(draft), [sow('2026-03-02', batch)]), 'P4513');
  const twice = id();
  await rejectsWith(
    schedule(draft, await review(draft), [sow('2026-03-03', twice), sow('2026-03-04', twice)]),
    'P4513',
  );
  // A cancelled sowing keeps its batch id, which a transplant may still name.
  await revise(sowing, { date: '2026-03-01', cancel: true });
  await rejectsWith(schedule(draft, await review(draft), [sow('2026-03-01', batch)]), 'P4513');
});

test('a dated sowing batch whose destination carries its transplant target is accepted', async () => {
  const { pattern } = cropArea;
  const plant = pattern.crop;
  const garden = await createGarden(layout([clearedGround(cropArea), neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [],
      },
    }),
  );
  const source = {
    bedId: bed.id,
    areaId: cropArea.id,
    bedName: bed.name,
    areaNumber: 1,
    count: 3,
    transplantTarget: 2,
  };
  // The count holds the survival margin over the target of 2 seedlings.
  const line = { crop: plant, planned: 3, buffer: 0, sources: [source] };
  const sowingBatchId = id();
  const [sowing] = await schedule(draft, await review(draft), [
    work('seedbed_sowing', '2026-03-01', { bedId: '', seedbedLines: [line], sowingBatchId }),
  ]);
  assert.equal(sowing.sowing_batch_id, sowingBatchId);
  assert.deepEqual(sowing.seedbed_lines, [line]);
});

test('seedbed sowing can store a quantity above the transplant position limit', async () => {
  const { pattern } = cropArea;
  const plant = pattern.crop;
  const garden = await createGarden(layout([clearedGround(cropArea), neighbour]));
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [],
      },
    }),
  );
  const sow = (count) =>
    work('seedbed_sowing', baselineDate, {
      bedId: '',
      seedbedLines: [
        {
          crop: plant,
          planned: count,
          buffer: 0,
          sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count }],
        },
      ],
    });
  const info = await review(draft);
  await rejectsWith(schedule(draft, info, [sow(100000001)]), 'P4502');
  const [activity] = await schedule(draft, info, [sow(25000)]);
  assert.equal(activity.seedbed_lines[0].planned, 25000);
});

test('seedbed position completion is atomic and different crops retain distinct positions', async () => {
  const area = { ...cropArea, pattern: { ...patternArea('in-row').pattern, sequence: 'shifted' } };
  const { pattern } = area;
  const [a, b] = pattern.components.map((entry) => entry.crop);
  const garden = await createGarden(layout([clearedGround(area), neighbour]));
  const draft = await save(
    garden,
    layout([area, neighbour], {
      seedbed: {
        links: [a, b].map((plant) => ({ bedId: bed.id, areaId: area.id, cropKey: plant.id, transplantOnly: true })),
        manual: [],
      },
    }),
  );
  const line = (plant) => [
    {
      crop: plant,
      planned: 3,
      buffer: 0,
      sources: [{ bedId: bed.id, areaId: area.id, bedName: bed.name, areaNumber: 1, count: 3 }],
    },
  ];
  const batch = (plant, positions, source) =>
    work('transplant', plantingDate, {
      ...areaScope,
      seedbedLines: line(plant),
      transplantBatch: { cropKey: plant.id, positions, seedbedCount: source === 'seedbed' ? positions.length : 0 },
    });
  const actual = (positions, lost = 0) => [{ actual: positions.length, positions, lost, discarded: 0 }];
  await rejectsWith(schedule(draft, await review(draft), [batch(a, ['1:1:0'], 'seedbed')]), 'P4525');
  const before = await review(draft);
  const withLoss = actual(['0:0:0'], 1);
  await rejectsWith(
    recordActivity(draft, before, batch(a, ['0:0:0'], 'seedbed'), plantingDate, { actual: withLoss }),
    'P4501',
  );
  assert.equal((await review(draft)).baseId, before.baseId);
  assert.deepEqual((await review(draft)).transplantReservations, []);
  await recordActivity(draft, before, work('seedbed_sowing', '', { bedId: '', seedbedLines: line(a) }), '2026-03-02', {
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
  await rejectsWith(
    one(
      "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)->'activity')).*",
      [garden, oldLayout.id, oldLayout.version, id(), '2026-03-07', '', actual(['0:1:1'])],
    ),
    'P4510',
  );
  assert.equal(
    (await one('select status from public.garden_activities where id=$1', [oldLayout.id])).status,
    'planned',
  );
});

test('a transplant without chosen positions cannot be scheduled or recorded', async () => {
  const garden = await createGarden(layout([clearedGround(cropArea), neighbour]));
  const mixed = { ...cropArea, pattern: patternArea('alternating').pattern };
  const plants = mixed.pattern.components.map(({ crop: plant }) => plant);
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const links = plants.map(({ id }) => ({ bedId: bed.id, areaId: cropArea.id, cropKey: id, transplantOnly: true }));
  const draft = await save(garden, layout([mixed, neighbour], { seedbed: { links, manual: [] } }));
  const info = await review(draft);
  const lines = plants.map((plant) => ({ crop: plant, planned: 4, buffer: 0, sources: [source] }));
  await rejectsWith(
    schedule(draft, info, [work('transplant', plantingDate, { ...areaScope, seedbedLines: lines })]),
    'P4525',
  );
  await rejectsWith(
    schedule(draft, info, [
      work('transplant', plantingDate, { ...areaScope, transplantCropKey: plants[0].id, seedbedLines: [lines[0]] }),
    ]),
    'P4525',
  );
  await rejectsWith(
    recordActivity(draft, info, work('transplant', '', { ...areaScope, seedbedLines: [lines[0]] }), plantingDate),
    'P4525',
  );
});

test('saving crop removal in a draft preserves scheduled work and the recorded seedbed ledger', async () => {
  const { pattern } = cropArea;
  const cleared = clearedGround({ ...cropArea, mulch: [] });
  const garden = await createGarden(layout([cleared, neighbour]));
  const plant = pattern.crop;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const draft = await save(
    garden,
    layout([cropArea, neighbour], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [{ crop: plant, seeds: 2 }],
      },
    }),
  );
  const info = await review(draft);
  const [sowing, transplant] = await schedule(draft, info, [
    work('seedbed_sowing', '2026-03-02', {
      bedId: '',
      seedbedLines: [{ crop: plant, planned: 6, buffer: 2, sources: [source] }],
    }),
    work('transplant', plantingDate, {
      ...areaScope,
      seedbedLines: [{ crop: plant, planned: 4, buffer: 0, sources: [source] }],
      transplantBatch: fromSeedbed(plant, 4),
    }),
  ]);
  await completeSeedbed(sowing, '2026-03-02', 6);
  const readActivity = (activity) =>
    one('select status,version,seedbed_lines,planned_snapshot from public.garden_activities where id=$1', [
      activity.id,
    ]);
  const readStock = () => one('select changes from public.garden_seedbed_events where activity_id=$1', [sowing.id]);
  const activitiesBefore = await Promise.all([readActivity(sowing), readActivity(transplant)]);
  const stockBefore = await readStock();
  const expected = layout([{ ...cleared, mulch: layers }, neighbour], { seedbed: { links: [], manual: [] } });
  const updated = await save(garden, expected, draft.id, draft.version);
  await rejectsWith(save(garden, draft.document, draft.id, draft.version), '40001');
  assert.deepEqual(updated.document, expected);
  assert.equal((await one('select version from public.garden_drafts where id=$1', [draft.id])).version, 2);
  assert.deepEqual(
    (await review(updated)).proposals.map((proposal) => proposal.type),
    ['mulch'],
  );
  assert.deepEqual(await Promise.all([readActivity(sowing), readActivity(transplant)]), activitiesBefore);
  assert.deepEqual(await readStock(), stockBefore);
  assert.equal(stockBefore.changes[0].sown, 6);
});

test('cancelling scheduled sowing or transplanting leaves the other activity scheduled', async () => {
  const garden = await createGarden(layout([neighbour]));
  const plant = cropArea.pattern.crop;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 2, count: 4 };
  const draft = await save(
    garden,
    layout([neighbour, cropArea], {
      seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }], manual: [] },
    }),
  );
  const lines = [{ crop: plant, planned: 4, buffer: 0, sources: [source] }];
  const sowingWork = work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedLines: lines });
  const info = await review(draft);
  const [sowing, transplant] = await schedule(draft, info, [
    sowingWork,
    work('transplant', plantingDate, { ...areaScope, seedbedLines: lines, transplantBatch: fromSeedbed(plant, 4) }),
  ]);
  const cancel = (activity) => revise(activity, { notes: activity.notes, cancel: true });
  const scheduledIds = async () =>
    (await review(draft)).related.filter((activity) => activity.status === 'planned').map((activity) => activity.id);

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
  const plant = cropArea.pattern.crop;
  const source = { bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 };
  const draft = await save(
    garden,
    layout([neighbour, cropArea], {
      seedbed: { links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }], manual: [] },
    }),
  );
  const lines = [{ crop: plant, planned: 4, buffer: 0, sources: [source] }];
  const sowingWork = work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedLines: lines });
  const transplantWork = work('transplant', plantingDate, {
    ...areaScope,
    seedbedLines: lines,
    transplantBatch: fromSeedbed(plant, 4),
  });
  const [sowing, transplant] = await schedule(draft, await review(draft), [sowingWork, transplantWork]);
  const unplan = (activity, draftVersion = draft.version, activityVersion = activity.version, draftId = draft.id) =>
    db.query('select public.unplan_garden_activity($1,$2,$3,$4,$5)', [
      garden,
      draftId,
      draftVersion,
      activity.id,
      activityVersion,
    ]);
  const otherDraft = await save(garden, draft.document);
  await rejectsWith(unplan(transplant, otherDraft.version, transplant.version, otherDraft.id), '42501');
  await rejectsWith(unplan(transplant, draft.version + 1), '40001');
  await rejectsWith(unplan(transplant, draft.version, transplant.version + 1), '40001');
  await user(outsider);
  await rejectsWith(unplan(transplant), '42501');
  await user(owner);

  await unplan(transplant);
  await unplan(transplant);
  assert.equal(await one('select id from public.garden_activities where id=$1', [transplant.id]), undefined);
  assert.deepEqual(
    (await review(draft)).related.map((activity) => activity.id),
    [sowing.id],
  );
  assert.deepEqual(await one('select document,version from public.garden_drafts where id=$1', [draft.id]), {
    document: draft.document,
    version: draft.version,
  });
  const [replacement] = await schedule(draft, await review(draft), [{ ...transplantWork, plannedDate: mulchDate }]);
  assert.notEqual(replacement.id, transplant.id);
  assert.deepEqual(replacement.seedbed_lines, lines);
  const completedSowing = await completeSeedbed(sowing, '2026-03-02', 4);
  await rejectsWith(unplan(completedSowing), '40001');
  await record(draft, today);
  await rejectsWith(unplan(replacement), 'P4514');
});

test('a saved draft can drop the transplant area and schedule the sowing seeds without a destination', async () => {
  const garden = await createGarden();
  const plant = cropArea.pattern.crop;
  const draft = await save(
    garden,
    layout([cropArea], {
      seedbed: {
        links: [{ bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true }],
        manual: [{ crop: plant, seeds: 2 }],
      },
    }),
  );
  const updated = await save(
    garden,
    layout([], { seedbed: { links: [], manual: [{ crop: plant, seeds: 6 }] } }),
    draft.id,
    draft.version,
  );
  assert.deepEqual(updated.document.beds[0].areaPlan.areas, []);
  const info = await review(updated);
  assert.equal(
    info.proposals.some((proposal) => proposal.areaId === cropArea.id),
    false,
  );
  const lines = [{ crop: plant, planned: 6, buffer: 6, sources: [] }];
  const [sowing] = await schedule(updated, info, [
    work('seedbed_sowing', '2026-03-02', { bedId: '', seedbedLines: lines }),
  ]);
  assert.deepEqual(sowing.seedbed_lines, lines);
  assert.equal(sowing.status, 'planned');
});

test('a saved transplant-only link still accepts independent transplant work', async () => {
  const garden = await createGarden();
  const plant = cropArea.pattern.crop;
  const link = { bedId: bed.id, areaId: cropArea.id, cropKey: plant.id, transplantOnly: true };
  const draft = await save(
    garden,
    layout([cropArea], { seedbed: { links: [link], manual: [{ crop: plant, seeds: 3 }] } }),
  );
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
      crop: plant,
      planned: 4,
      buffer: 0,
      sources: [{ bedId: bed.id, areaId: cropArea.id, bedName: bed.name, areaNumber: 1, count: 4 }],
    },
  ];
  const [transplant] = await schedule(updated, await review(updated), [
    work('transplant', plantingDate, { ...areaScope, seedbedLines: lines, transplantBatch: fromSeedbed(plant, 4) }),
  ]);
  assert.deepEqual(transplant.seedbed_lines, lines);
  assert.equal(transplant.status, 'planned');
});

test('ground work saved in a draft cannot be scheduled: neither a ground preparation nor a product application', async () => {
  const garden = await createGarden();
  const dig = { id: id(), type: 'prepare_ground', title: 'Dig', notes: '' };
  const document = { ...base, beds: [{ ...bed, areaPlan: { ...patternPlan(cropArea), groundWork: [dig] } }] };
  const draft = await save(garden, document);
  const info = await review(draft);
  await rejectsWith(schedule(draft, info, [{ ...work('prepare_ground'), groundWorkId: dig.id }]), '22023');
  await rejectsWith(schedule(draft, info, [work('apply_product', plantingDate, areaScope)]), '22023');
});

test('shared editors can schedule and reschedule; outsiders cannot inspect or save schedules', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  const info = await review(draft);
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  await user(outsider);
  await rejectsWith(review(draft), '42501');
  await rejectsWith(schedule(draft, info, [work('care')]), '42501');
  await user(editor);
  const [activity] = await schedule(draft, info, [work('care')]);
  const request = id();
  const revised = await revise(activity, { date: mulchDate, request });
  assert.equal(revised.planned_date.toISOString().slice(0, 10), mulchDate);
  assert.deepEqual(await revise(activity, { date: mulchDate, request }), revised);
  await rejectsWith(revise(activity, { date: plantingDate, request }), '22023');
  await rejectsWith(revise(activity, { date: plantingDate }), '40001');
  // Another member's request id is refused, not taken for a stale change.
  await user(owner);
  await rejectsWith(revise(activity, { date: mulchDate, request }), '22023');
  await user(editor);
  assert.equal((await revise(revised, { cancel: true })).status, 'cancelled');
  await rejectsWith(revise(revised, { cancel: true }), '40001');
  await user(owner);
});

test('resizing an area clears incompatible planting as an explicit preparation step', async () => {
  const established = {
    ...cropArea,
    pattern: {
      ...cropArea.pattern,
      crop: {
        ...cropArea.pattern.crop,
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
      components: [{ crop: cropArea.pattern.crop, percentage: 100 }],
    },
  },
};

const cutRow = (profile = 'spring', sowingId) => ({
  ...work('mulch', '2026-03-08', areaScope),
  title: 'Cut green manure for mulch',
  greenManureCut: { profile, sowingId, nextCropDate: '2026-03-09' },
});

const greenSowingRow = { ...work('planting', plantingDate, areaScope), greenManureSowing: true };

const unplan = (draft, activity) =>
  db.query('select public.unplan_garden_activity($1,$2,$3,$4,$5)', [
    draft.garden_id,
    draft.id,
    draft.version,
    activity.id,
    activity.version,
  ]);

const reviseGreenActivity = (activity, date, cancel = false) => revise(activity, { date, cancel });

test('a linked green manure cut records the current area as mulch once and preserves its other layers', async () => {
  const garden = await createGarden(layout([cropArea, neighbour]));
  const draft = await save(garden, layout([greenArea, neighbour]));
  const info = await review(draft);
  const request = id();
  await db.as(null);
  await db.query(
    "update public.mulch_types set estimate_mode='bulk', default_depth_cm=2 where name='Green manure cuttings'",
  );
  await user(owner);
  const [sowing, cut] = await schedule(draft, info, [greenSowingRow, cutRow()], request);
  assert.equal(cut.green_manure_cut.sowingId, sowing.id);
  assert.equal(cut.green_manure_cut.material.defaultDepthCm, 2);
  await db.as(null);
  await db.query(
    "update public.mulch_types set estimate_mode=null, default_depth_cm=null where name='Green manure cuttings'",
  );
  await user(owner);
  assert.deepEqual(
    (await schedule(draft, info, [greenSowingRow, cutRow()], request)).map((activity) => activity.id),
    [sowing.id, cut.id],
  );
  await rejectsWith(schedule(draft, info, [cutRow('spring', sowing.id)]), 'P4513');
  await rejectsWith(done(cut, '2026-03-08'), 'P4515');
  await rejectsWith(unplan(draft, sowing), 'P4516');
  await rejectsWith(reviseGreenActivity(sowing, plantingDate, true), 'P4516');
  await rejectsWith(reviseGreenActivity(cut, '2026-03-02'), 'P4519');
  await done(sowing, '2026-03-04');
  assert.equal((await review(draft)).related.find((activity) => activity.id === sowing.id).completedDate, '2026-03-04');
  await rejectsWith(done(cut, plantingDate), 'P4515');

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
  // The draft took the layer the later one laid, with a new version.
  assert.equal(
    (await review(await current(draft))).related.find((activity) => activity.id === cut.id).status,
    'completed',
  );
});

test('green manure cutting can be unplanned and scheduled again for its recorded sowing', async () => {
  const garden = await createGarden(layout([cropArea]));
  const draft = await save(garden, layout([greenArea]));
  const info = await review(draft);
  await rejectsWith(schedule(draft, info, [greenSowingRow, { ...cutRow(), plannedDate: '2026-03-02' }]), 'P4519');
  assert.equal((await review(draft)).related.length, 0);
  const [sowing, firstCut] = await schedule(draft, info, [greenSowingRow, cutRow('autumn')]);
  await done(sowing, plantingDate);
  await unplan(draft, firstCut);
  const fresh = await review(draft);
  assert.equal(fresh.related.find((activity) => activity.id === sowing.id).status, 'completed');
  const [secondCut] = await schedule(draft, fresh, [cutRow('autumn', sowing.id)]);
  assert.equal(secondCut.green_manure_cut.sowingId, sowing.id);
  assert.equal((await reviseGreenActivity(secondCut, secondCut.planned_date, true)).status, 'cancelled');
  const [replacement] = await schedule(draft, await review(draft), [cutRow('autumn', sowing.id)]);
  assert.equal(replacement.green_manure_cut.profile, 'autumn');
});

test('green manure cutting leaves history intact if the area has no layer capacity or has a replacement crop', async () => {
  const fullLayers = Array.from({ length: 8 }, (_, index) => ({ ...layers[0], id: `layer-${index}` }));
  const garden = await createGarden(layout([{ ...cropArea, mulch: fullLayers }]));
  const draft = await save(garden, layout([{ ...greenArea, mulch: fullLayers }]));
  const [sowing, cut] = await schedule(draft, await review(draft), [greenSowingRow, cutRow()]);
  await done(sowing, plantingDate);
  await rejectsWith(done(cut, '2026-03-08'), 'P4517');
  const replacement = await save(garden, layout([{ ...cropArea, mulch: fullLayers }]));
  const [plant] = await schedule(replacement, await review(replacement), [work('planting', mulchDate, areaScope)]);
  await done(plant, mulchDate);
  await rejectsWith(done(cut, '2026-03-08'), 'P4518');
  assert.equal(
    (await one('select status,completion_record_id from public.garden_activities where id=$1', [cut.id]))
      .completion_record_id,
    null,
  );
  assert.equal(
    (await review(await current(draft))).related.find((activity) => activity.id === cut.id).status,
    'planned',
  );
});

test('the review says whether its draft version is recorded, and completed work comes back with its record', async () => {
  const garden = await createGarden(layout([neighbour]));
  const draft = await save(garden, layout([neighbour, cropArea]));
  const info = await review(draft);
  assert.equal(info.recorded, false);
  const call = async (sql, values) => (await one(`select public.${sql} as result`, values)).result;
  const recordValues = [
    garden,
    draft.id,
    draft.version,
    info.baseId,
    info.baseVersion,
    id(),
    work('layout', '', areaScope),
    '2026-03-02',
  ];
  const recordRow = () => call("record_garden_activity($1,$2,$3,'UTC',$4,$5,$6,$7,$8,'',true,null)", recordValues);
  const prepared = await recordRow();
  assert.equal(prepared.activity.status, 'completed');
  assert.equal(prepared.record.id, prepared.activity.completion_record_id);
  assert.deepEqual(
    prepared.record.scene,
    (await one('select scene from public.garden_records where id=$1', [prepared.record.id])).scene,
  );
  assert.deepEqual(await recordRow(), prepared);

  const [care] = await schedule(draft, await review(draft), [work('care')]);
  const request = id();
  const complete = () =>
    call("complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true)", [
      garden,
      care.id,
      care.version,
      request,
      plantingDate,
    ]);
  const logged = await complete();
  assert.equal(logged.activity.id, care.id);
  assert.equal(logged.activity.status, 'completed');
  assert.equal(logged.record, null);
  assert.deepEqual(await complete(), logged);

  const whole = await save(garden, layout([neighbour, cropArea]));
  await record(whole, plantingDate);
  assert.equal((await review(whole)).recorded, true);
});

test('recorded areas keep the numbers they have in the draft, whatever the order they are done in', async () => {
  const garden = await createGarden();
  const narrow = (area) => ({ ...clearedGround({ ...area, widthCm: 60, mulch: [] }) });
  const first = narrow(cropArea);
  const second = narrow({ ...cropArea, id: 'neighbour', xCm: 80 });
  const third = narrow({ ...cropArea, id: 'third', xCm: 160 });
  const areaIds = async (activity) => (await scene(activity)).beds[0].areaPlan.areas.map((area) => area.id);
  await record(await save(garden, layout([third])), baselineDate);
  const draft = await save(garden, layout([first, second, third]));
  const info = await review(draft);
  const [later, earlier] = await schedule(draft, info, [
    work('layout', plantingDate, { areaId: second.id }),
    work('layout', plantingDate, areaScope),
  ]);
  assert.deepEqual(await areaIds(await done(later, plantingDate)), ['neighbour', 'third']);
  assert.deepEqual(await areaIds(await done(earlier, plantingDate)), ['tomatoes', 'neighbour', 'third']);
});
