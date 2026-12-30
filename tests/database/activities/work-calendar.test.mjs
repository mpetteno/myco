import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';

const bed = { id: 'bed-a', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 200 };
const area = patternArea('single');
const layer = { id: 'straw-layer', material: { id: 'straw', name: 'Straw', version: 1, notes: '' } };

const scene = (mulch = []) => ({
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan({ ...area, mulch }) }],
});

const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
const today = '2026-11-24';
let db, garden, other, draft, otherDraft;
const user = (id) => db.as(id);
const row = async (sql, args) => (await db.query(sql, args)).rows[0];

const count = async (table, gardenId = garden) =>
  Number((await row(`select count(*) from public.${table} where garden_id=$1`, [gardenId])).count);

const createGarden = async (ownerId, name) =>
  (
    await row(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [ownerId, name, location],
    )
  ).id;

const saveDraft = (gardenId, document, current) =>
  row('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
    gardenId,
    current?.id ?? crypto.randomUUID(),
    current?.version ?? null,
    crypto.randomUUID(),
    'Plan',
    document,
  ]);

const review = async (source) =>
  (
    await row('select public.review_garden_draft($1,$2,$3,$4) as info', [
      source.garden_id,
      source.id,
      source.version,
      'UTC',
    ])
  ).info;

const work = (values = {}) => ({
  activityType: values.type ?? 'care',
  plannedDate: values.date ?? today,
  title: values.title ?? 'Water herbs',
  notes: values.notes ?? '',
  ...(values.bed === undefined ? {} : { bedId: values.bed }),
  ...(values.area ? { areaId: values.area } : {}),
  ...(values.items === undefined ? {} : { workItems: values.items }),
  ...(values.recap === undefined ? {} : { workRecap: values.recap }),
});

// Schedules one activity from a draft as reviewed now.
async function schedule(values = {}, source = draft) {
  const info = await review(source);
  return row('select * from public.schedule_garden_activities($1,$2,$3,$4,$5,$6,$7,$8)', [
    source.garden_id,
    source.id,
    source.version,
    'UTC',
    info.baseId,
    info.baseVersion,
    values.request ?? crypto.randomUUID(),
    JSON.stringify([work(values)]),
  ]);
}

const revise = (activity, values = {}) =>
  row('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
    activity.garden_id,
    activity.id,
    values.version ?? activity.version,
    values.request ?? crypto.randomUUID(),
    values.date ?? activity.planned_date,
    values.title ?? activity.title,
    values.notes ?? activity.notes,
    values.recap ?? activity.work_recap,
    JSON.stringify(values.items ?? activity.work_items),
    values.cancel ?? false,
  ]);

const complete = (activity, values = {}) =>
  row(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,$7)->'activity')).*",
    [
      activity.garden_id,
      activity.id,
      values.version ?? activity.version,
      values.request ?? crypto.randomUUID(),
      values.date ?? '2026-11-25',
      values.notes ?? 'Done',
      values.confirmed ?? true,
    ],
  );

// The owner's recorded garden, shared with the editor, with a mulch draft; and the
// outsider's own garden with a draft. Each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'other@example.test' },
  });
  await seedCatalogue(db);
  await user(outsider);
  other = await createGarden(outsider, 'Other');
  otherDraft = await saveDraft(other, scene());
  await user(owner);
  garden = await createGarden(owner, 'Garden');
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  const base = await saveDraft(garden, scene());
  await db.query("select public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
    garden,
    base.id,
    base.version,
    crypto.randomUUID(),
    crypto.randomUUID(),
    '2026-11-01',
    'Initial garden',
    '',
    null,
  ]);
  draft = await saveDraft(garden, scene([layer]));
  return { db, garden, other, draft, otherDraft };
});

// Each test starts as the owner.
beforeEach(async () => {
  ({ db, garden, other, draft, otherDraft } = await setup());
  await user(owner);
});

afterEach(() => db.close());

test('work that changes nothing in the garden is metadata only: scheduling, revising, cancelling and completing add no records', async () => {
  await user(owner);
  const request = crypto.randomUUID(),
    records = await count('garden_records');
  const activity = await schedule({ request, bed: 'bed-a' });
  assert.equal(activity.version, 1);
  assert.equal(activity.bed_name, 'Herbs');
  assert.equal(activity.status, 'planned');
  assert.deepEqual(activity.activity_changes, []);
  assert.deepEqual(activity.work_items, []);
  assert.equal(activity.work_recap, '');
  assert.deepEqual(await schedule({ request, bed: 'bed-a' }), activity);
  await rejectsWith(schedule({ request, bed: 'bed-a', title: 'Different payload' }), '22023');
  await user(editor);
  const changed = await revise(activity, { date: '2026-11-28' });
  assert.equal(changed.version, 2);
  await rejectsWith(revise(activity, { date: '2026-11-29' }), '40001');
  const cancelled = await revise(changed, { cancel: true });
  assert.equal(cancelled.status, 'cancelled');
  await rejectsWith(complete(cancelled), '40001');
  const done = await complete(await schedule({ bed: 'bed-a' }));
  assert.equal(done.status, 'completed');
  assert.equal(done.completion_record_id, null);
  assert.equal(done.completed_date.toISOString().slice(0, 10), '2026-11-25');
  assert.equal(done.completed_notes, 'Done');
  const gardenWide = await complete(await schedule({ type: 'other', title: 'Tidy the shed' }));
  assert.equal(gardenWide.bed_id, null);
  assert.equal(gardenWide.completion_record_id, null);
  assert.equal(await count('garden_records'), records);
  assert.equal((await row('select version from public.gardens where id=$1', [garden])).version, 1);
  await user(owner);
});

// Adds an activity that no draft holds; `values.done` records it as done on its day.
const add = (values = {}) =>
  row("select * from public.add_garden_activity($1,$2,'UTC',$3,$4,$5)", [
    garden,
    values.request ?? crypto.randomUUID(),
    JSON.stringify(work(values)),
    values.done ?? false,
    values.photos ?? [],
  ]);

test('care and other work is planned without a draft, then revised and completed as any other', async () => {
  const records = await count('garden_records');
  const activity = await add({ type: 'other', title: ' Drip lines ', bed: 'bed-a', recap: 'Two lines' });
  assert.equal(activity.status, 'planned');
  assert.equal(activity.title, 'Drip lines');
  assert.equal(activity.bed_name, 'Herbs');
  assert.deepEqual(activity.activity_changes, []);
  assert.deepEqual([activity.planned_snapshot, activity.source_draft_id, activity.completed_date], [null, null, null]);
  await user(editor);
  const moved = await revise(activity, { date: '2026-10-01' });
  // Before the latest record of the garden, of 1 November: nothing in the garden changes.
  const done = await complete(moved, { date: '2026-10-02' });
  assert.equal(done.status, 'completed');
  assert.equal(done.completion_record_id, null);
  assert.equal(await count('garden_records'), records);
});

test('work without a draft is recorded as done on a past day, also before the garden was first recorded', async () => {
  const request = crypto.randomUUID();
  const done = await add({ request, title: 'Put up the nets', notes: 'Fine mesh', date: '2025-04-03', done: true });
  assert.equal(done.id, request);
  assert.equal(done.status, 'completed');
  assert.equal(done.bed_id, null);
  assert.equal(done.completed_date.toISOString().slice(0, 10), '2025-04-03');
  assert.equal(done.completed_notes, 'Fine mesh');
  assert.equal(done.completion_record_id, null);
  const again = await add({ request, title: 'Put up the nets', notes: 'Fine mesh', date: '2025-04-03', done: true });
  assert.deepEqual(again, done);
  await rejectsWith(add({ request, title: 'Other nets', date: '2025-04-03', done: true }), '22023');
  await rejectsWith(add({ date: '2999-01-01', done: true }), 'P4522');
});

test('work without a draft is only care or other, on a bed the garden has, and by its members', async () => {
  await rejectsWith(add({ type: 'planting', bed: 'bed-a' }), '22023');
  await rejectsWith(add({ type: 'mulch', bed: 'bed-a' }), '22023');
  await rejectsWith(add({ bed: 'gone' }), '22023');
  await rejectsWith(add({ title: ' ' }), '22023');
  await rejectsWith(add({ items: [{ id: 'a', text: '', done: false }] }), '22023');
  await rejectsWith(add({ photos: ['a/b'] }), '22023');
  await user(outsider);
  await rejectsWith(add(), '42501');
});

test('work recap and checklist are saved with the activity, revised with version checks and kept through completion', async () => {
  await user(owner);
  const items = [{ id: 'instruction', text: 'Plant 6 tomatoes', done: false }],
    request = crypto.randomUUID();
  const activity = await schedule({ bed: 'bed-a', items, recap: 'Bed recap', title: 'Plant tomatoes' });
  assert.deepEqual(activity.work_items, items);
  assert.equal(activity.work_recap, 'Bed recap');
  await user(editor);
  const ticked = [{ ...items[0], done: true }];
  const progress = await revise(activity, { items: ticked, request });
  assert.equal(progress.version, 2);
  assert.equal(progress.status, 'planned');
  assert.equal(progress.completion_record_id, null);
  assert.deepEqual(await revise(activity, { items: ticked, request }), progress);
  await rejectsWith(revise(activity, { items, request }), '22023');
  await rejectsWith(revise(activity, { items }), '40001');
  const completed = await complete(progress);
  assert.equal(completed.status, 'completed');
  assert.deepEqual(completed.work_items, ticked);
  assert.equal(completed.work_recap, 'Bed recap');
  await rejectsWith(revise(completed, { items }), '40001');
  await user(outsider);
  await rejectsWith(revise(progress, { items }), '42501');
  await db.as(null, 'anon');
  await rejectsWith(revise(progress, { items }), '42501');
  await user(owner);
});

test('work checklist validation rejects malformed, duplicate and oversized items without partial activities', async () => {
  await user(owner);
  const before = await count('garden_activities');
  const valid = { id: 'item', text: 'Water if needed', done: false };
  for (const items of [
    null,
    {},
    [{}],
    [{ ...valid, done: 1 }],
    [{ ...valid, text: ' ' }],
    [{ ...valid, extra: 'layout' }],
    [valid, valid],
    Array.from({ length: 101 }, (_, i) => ({ ...valid, id: String(i) })),
  ])
    await rejectsWith(schedule({ items }), '22023');
  await rejectsWith(schedule({ items: [valid], recap: 'x'.repeat(4001) }), '22023');
  assert.equal(await count('garden_activities'), before);
  const activity = await schedule({ items: [valid] });
  for (const items of [{}, [{ ...valid, done: 1 }], [valid, valid]])
    await rejectsWith(revise(activity, { items }), '22023');
  const cancelled = await revise(activity, { cancel: true });
  assert.equal(cancelled.status, 'cancelled');
  assert.deepEqual(cancelled.work_items, activity.work_items);
});

test('invalid details and scopes that exist in neither the draft nor the garden cannot be scheduled', async () => {
  await user(owner);
  const before = await count('garden_activities');
  for (const [values, code] of [
    [{ title: ' ' }, '22023'],
    [{ title: 'x'.repeat(121) }, '22023'],
    [{ type: 'unknown' }, '22023'],
    [{ type: 'seedbed_loss' }, '22023'],
    [{ notes: 'x'.repeat(2001) }, '22023'],
    // Refused by the date type before the function's own check.
    [{ date: '0000-01-01' }, '22008'],
  ])
    await rejectsWith(schedule(values), code);
  for (const values of [{ bed: 'missing' }, { bed: 'bed-a', area: 'missing' }, { area: area.id }])
    await rejectsWith(schedule(values), '22023');
  assert.equal(await count('garden_activities'), before);
  // A draft of another garden is not a source for this one.
  await rejectsWith(
    row('select * from public.schedule_garden_activities($1,$2,$3,$4,null,1,$5,$6)', [
      garden,
      otherDraft.id,
      otherDraft.version,
      'UTC',
      crypto.randomUUID(),
      JSON.stringify([work()]),
    ]),
    'P0002',
  );
});

test('completing work that changes a bed records it once, for members only, without touching the draft', async () => {
  await user(owner);
  const activity = await schedule({ type: 'mulch', bed: 'bed-a', area: area.id, title: 'Mulch herbs' });
  assert.equal(activity.area_number, 1);
  assert.equal(activity.activity_changes.length, 1);
  await rejectsWith(complete(activity, { confirmed: false }), '22023');
  const request = crypto.randomUUID(),
    done = await complete(activity, { request });
  assert.equal(done.status, 'completed');
  assert.ok(done.completion_record_id);
  assert.deepEqual(await complete(activity, { request }), done);
  await rejectsWith(complete(activity), '40001');
  const event = await row('select * from public.garden_records where id=$1', [done.completion_record_id]);
  assert.equal(event.kind, 'bed');
  assert.equal(event.bed_id, 'bed-a');
  assert.equal(event.record_date.toISOString().slice(0, 10), '2026-11-25');
  assert.equal(event.notes, 'Done');
  assert.equal(event.actor_id, owner);
  assert.deepEqual(event.scene, scene([layer]));
  assert.equal(
    Number(
      (
        await row('select count(*) from public.garden_records where activity_planned_date=$1 and garden_id=$2', [
          today,
          garden,
        ])
      ).count,
    ),
    1,
  );
  assert.deepEqual(await row('select document,version from public.garden_drafts where id=$1', [draft.id]), {
    document: draft.document,
    version: draft.version,
  });
  await user(outsider);
  assert.equal(await count('garden_record_summaries'), 0);
  await user(editor);
  const summary = await row('select * from public.garden_record_summaries where id=$1', [done.completion_record_id]);
  assert.equal(summary.bed_name, 'Herbs');
  assert.equal(summary.activity_planned_date.toISOString().slice(0, 10), today);
  assert.equal('scene' in summary, false);
  await user(owner);
});

test('calendar subscriptions are owner-managed and follow activity and record changes', async () => {
  const manage = async (action, expectedFeedId = null, statuses = null, types = null) => {
    const [call, values] = {
      load: ['load_garden_calendar_subscription($1)', [garden]],
      save: ['save_garden_calendar_subscription($1,$2,$3,$4)', [garden, expectedFeedId, statuses, types]],
      reset: ['reset_garden_calendar_subscription($1,$2)', [garden, expectedFeedId]],
      disable: ['delete_garden_calendar_subscription($1,$2)', [garden, expectedFeedId]],
    }[action];
    return (await db.query(`select public.${call} as data`, values)).rows[0].data;
  };
  const read = async (feedId) =>
    (await db.query('select public.read_garden_calendar_feed($1) as data', [feedId])).rows[0].data;
  async function feed(id) {
    await db.as(null, 'service_role');
    try {
      return await read(id);
    } finally {
      await user(owner);
    }
  }

  await user(editor);
  await rejectsWith(manage('load'), '42501');
  await rejectsWith(manage('save', null, ['planned'], ['planting']), '42501');
  await user(outsider);
  await rejectsWith(manage('load'), '42501');

  await user(owner);
  assert.equal(await manage('load'), null);
  await rejectsWith(manage('save', null, [], ['planting']), '22023');
  await rejectsWith(manage('save', null, ['cancelled'], ['planting']), '22023');
  await rejectsWith(manage('save', null, ['planned'], ['moon']), '22023');
  const subscription = await manage('save', null, ['planned'], ['planting']);
  assert.deepEqual(await manage('load'), subscription);
  await rejectsWith(read(subscription.feedId), '42501');
  await rejectsWith(db.query('select * from public.garden_calendar_subscriptions'), '42501');
  assert.deepEqual(await feed(subscription.feedId), { name: 'Garden', events: [] });

  await user(outsider);
  await schedule({ type: 'planting', title: 'Another garden', date: '2026-11-25' }, otherDraft);
  await user(owner);
  // The draft replaces the crop, so planting it changes the bed and is recorded on completion.
  const replanted = await saveDraft(garden, {
    ...scene([layer]),
    beds: [{ ...bed, areaPlan: patternPlan({ ...patternArea('alternating'), mulch: [layer] }) }],
  });
  const planting = { type: 'planting', bed: 'bed-a', area: area.id, title: 'Plant herbs', notes: 'Keep in Myco' };
  await revise(await schedule({ ...planting, title: 'Cancelled planting' }, replanted), { cancel: true });
  const activity = await schedule(planting, replanted);
  const uid = 'task-' + activity.id;
  const event = (await feed(subscription.feedId)).events[0];
  assert.deepEqual(Object.keys(event).sort(), ['area_numbers', 'day', 'id', 'title', 'updated_at']);
  assert.deepEqual([event.id, event.day, event.title, event.area_numbers], [uid, '2026-11-24', 'Plant herbs', '1']);

  const rescheduled = await revise(activity, { date: '2026-11-26', title: 'Plant new herbs' });
  await rejectsWith(schedule(planting, replanted), 'P4513');
  assert.deepEqual(
    (await feed(subscription.feedId)).events.map(({ id, day, title }) => [id, day, title]),
    [[uid, '2026-11-26', 'Plant new herbs']],
  );

  const completed = await complete(rescheduled, { date: '2026-11-27' });
  assert.ok(completed.completion_record_id);
  assert.deepEqual((await feed(subscription.feedId)).events, []);
  const updated = await manage('save', subscription.feedId, ['planned', 'completed'], ['planting']);
  assert.equal(updated.feedId, subscription.feedId);
  assert.deepEqual(
    (await feed(subscription.feedId)).events.map(({ id, day }) => [id, day]),
    [[uid, '2026-11-27']],
  );

  // A corrected record moves and renames the completed work; the activity keeps what was done.
  const recorded = await row('select * from public.garden_records where id=$1', [completed.completion_record_id]);
  const corrected = await row("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
    garden,
    recorded.id,
    recorded.version,
    crypto.randomUUID(),
    '2026-11-28',
    'Corrected planting',
    '',
    recorded.scene,
    'bed',
    'bed-a',
  ]);
  assert.deepEqual(
    (await feed(subscription.feedId)).events.map(({ id, day, title }) => [id, day, title]),
    [[uid, '2026-11-28', 'Corrected planting']],
  );
  assert.deepEqual(await row('select * from public.garden_activities where id=$1', [completed.id]), completed);
  await db.query('select public.delete_garden_record($1,$2,$3,$4)', [
    garden,
    corrected.id,
    corrected.version,
    crypto.randomUUID(),
  ]);
  assert.deepEqual((await feed(subscription.feedId)).events, []);

  const reset = await manage('reset', subscription.feedId);
  assert.notEqual(reset.feedId, subscription.feedId);
  assert.deepEqual(reset.activityTypes, ['planting']);
  assert.equal(await feed(subscription.feedId), null);
  await rejectsWith(manage('disable', subscription.feedId), '40001');
  await manage('disable', reset.feedId);
  assert.equal(await feed(reset.feedId), null);
});

test('a subscription names each status and type once, and a repeated reset or delete answers what is there now', async () => {
  await user(owner);
  const call = async (sql, values) => (await db.query(`select public.${sql} as data`, values)).rows[0].data;
  const save = (expected, statuses, types) =>
    call('save_garden_calendar_subscription($1,$2,$3,$4)', [garden, expected, statuses, types]);
  const reset = (expected) => call('reset_garden_calendar_subscription($1,$2)', [garden, expected]);
  const remove = (expected) => call('delete_garden_calendar_subscription($1,$2)', [garden, expected]);
  await rejectsWith(save(null, ['planned', 'planned'], ['care']), '22023');
  await rejectsWith(save(null, ['planned'], ['care', 'care']), '22023');
  const first = await save(null, ['planned'], ['care']);
  // The table refuses what the function would, whoever writes.
  await db.as(null);
  for (const [statuses, types] of [
    [[], ['care']],
    [['planned', 'planned'], ['care']],
    [[null], ['care']],
    [['planned'], []],
    [['planned'], ['care', 'care']],
    [['planned'], ['moon']],
  ])
    await rejectsWith(
      db.query('update public.garden_calendar_subscriptions set statuses=$2, activity_types=$3 where garden_id=$1', [
        garden,
        statuses,
        types,
      ]),
      '23514',
    );
  await user(owner);
  // A reset whose answer was lost, sent again, gets the address that replaced the old one.
  const second = await reset(first.feedId);
  assert.notEqual(second.feedId, first.feedId);
  assert.deepEqual(await reset(first.feedId), second);
  await rejectsWith(remove(first.feedId), '40001');
  await remove(second.feedId);
  // Once the feed is gone, a repeated delete is quiet and a repeated reset finds nothing.
  await remove(second.feedId);
  assert.equal(await reset(second.feedId), null);
  assert.equal(await call('load_garden_calendar_subscription($1)', [garden]), null);
});

test('revoked editors lose access and garden deletion removes activities and the calendar subscription', async () => {
  // Work in the outsider's garden, which the deletion must leave alone.
  await user(outsider);
  await schedule({ title: 'Another garden' }, otherDraft);
  await user(owner);
  const activity = await schedule();
  await db.query('select public.unshare_garden($1,$2)', [garden, editor]);
  await user(editor);
  await rejectsWith(schedule(), '42501');
  await rejectsWith(complete(activity), '42501');
  assert.equal(await count('garden_activities'), 0);
  assert.equal(await count('garden_record_summaries'), 0);
  await user(owner);
  const { feedId } = (
    await db.query("select public.save_garden_calendar_subscription($1,null,array['planned'],array['care']) as data", [
      garden,
    ])
  ).rows[0].data;
  await db.query('select public.delete_garden($1,1)', [garden]);
  await db.as(null, 'service_role');
  assert.equal((await db.query('select public.read_garden_calendar_feed($1) as data', [feedId])).rows[0].data, null);
  await db.as(null);
  for (const table of [
    'garden_activities',
    'garden_activity_receipts',
    'garden_records',
    'garden_drafts',
    'garden_calendar_subscriptions',
  ])
    assert.equal(await count(table), 0, table);
  await user(outsider);
  assert.equal((await db.query('select count(*) from public.gardens where id=$1', [other])).rows[0].count, 1);
  assert.equal(await count('garden_activities', other), 1);
});

test('another member cannot reuse a request id to schedule activities', async () => {
  const request = crypto.randomUUID();
  await user(owner);
  const scheduled = await schedule({ request });
  assert.equal((await schedule({ request })).id, scheduled.id, 'the same person may retry');
  await user(editor);
  await rejectsWith(schedule({ request }), '22023');
  await user(owner);
  assert.equal(await count('garden_activities'), 1);
});

// Two days ahead, so it is after today in every time zone.
const future = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

test('completed work is not dated after today in the time zone the browser sends', async () => {
  await user(owner);
  const activity = await schedule({ type: 'mulch', bed: 'bed-a', area: area.id, title: 'Mulch herbs' });
  const done = (date, zone) =>
    row(
      "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,$6,$7,$8)->'activity')).*",
      [activity.garden_id, activity.id, activity.version, crypto.randomUUID(), date, zone, 'Done', true],
    );
  await rejectsWith(done(future, 'UTC'), 'P4522');
  await rejectsWith(done('2026-11-25', null), '22023');
  assert.equal((await row('select status from public.garden_activities where id=$1', [activity.id])).status, 'planned');
});
