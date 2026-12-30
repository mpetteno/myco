import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';

const bed = { id: 'a', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };
const doc = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed] };
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
const today = '2026-11-25';
let db, garden, other;
const user = (id) => db.as(id);
const row = async (sql, args) => (await db.query(sql, args)).rows[0];

const createGarden = async (ownerId, name) =>
  (
    await row(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [ownerId, name, location],
    )
  ).id;

const save = (id, version = null, document = doc, request = crypto.randomUUID(), gardenId = garden) =>
  row('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
    gardenId,
    id,
    version,
    request,
    'Alternative',
    document,
  ]);

const review = async (draft, gardenId = garden) =>
  (await row('select public.review_garden_draft($1,$2,$3,$4) as info', [gardenId, draft.id, draft.version, 'UTC']))
    .info;

const checklist = [{ id: 'one', text: 'Plant herbs', done: false }];

const work = (options = {}) => ({
  activityType: options.type ?? 'layout',
  plannedDate: today,
  title: options.title ?? 'Build the herb bed',
  workRecap: 'Work',
  workItems: checklist,
  ...(options.type === 'care' ? {} : { bedId: bed.id }),
});

// Schedules one activity from the draft as reviewed now.
async function plan(draft, options = {}) {
  const gardenId = options.garden ?? garden;
  const info = options.info ?? (await review({ id: draft.id, version: options.version ?? draft.version }, gardenId));
  return row('select * from public.schedule_garden_activities($1,$2,$3,$4,$5,$6,$7,$8)', [
    gardenId,
    draft.id,
    options.version ?? draft.version,
    'UTC',
    info.baseId,
    info.baseVersion,
    options.request ?? crypto.randomUUID(),
    JSON.stringify([work(options)]),
  ]);
}

const complete = (activity, options = {}) =>
  row(
    "select (jsonb_populate_record(null::public.garden_activities, public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,$7)->'activity')).*",
    [
      activity.garden_id,
      activity.id,
      options.version ?? activity.version,
      options.request ?? crypto.randomUUID(),
      options.date ?? '2026-11-26',
      'Done',
      options.confirmed ?? true,
    ],
  );

const record = (draft, options = {}) =>
  row("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
    options.garden ?? garden,
    draft.id,
    options.version ?? draft.version,
    options.id ?? crypto.randomUUID(),
    options.request ?? crypto.randomUUID(),
    options.date ?? '2026-11-24',
    options.title ?? 'Done',
    '',
    options.bed ?? null,
  ]);

// The owner's garden shared with the editor, and the outsider's own garden; each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'outsider@example.test' },
  });
  await seedCatalogue(db);
  await user(outsider);
  other = await createGarden(outsider, 'Other');
  await user(owner);
  garden = await createGarden(owner, 'Garden');
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  return { db, garden, other };
});

// Each test starts as the owner.
beforeEach(async () => {
  ({ db, garden, other } = await setup());
  await user(owner);
});

afterEach(() => db.close());

test('independent drafts have optimistic versions, payload-aware retries, validation and editor access', async () => {
  const id = crypto.randomUUID(),
    request = crypto.randomUUID(),
    draft = await save(id, null, doc, request);
  assert.equal(draft.version, 1);
  assert.deepEqual(draft.document, doc);
  assert.equal(draft.created_by, owner);
  assert.deepEqual(await save(id, null, doc, request), draft);
  await rejectsWith(save(id, null, { ...doc, name: 'Wrong' }, request), '22023');
  await rejectsWith(save(crypto.randomUUID(), 1), 'P0002');
  await user(editor);
  // Another member cannot replay the owner's request: the id is refused.
  await rejectsWith(save(id, null, doc, request), '22023');
  const revised = await save(id, 1, { ...doc, name: 'Alternative' });
  assert.equal(revised.version, 2);
  await rejectsWith(save(id, 1), '40001');
  await rejectsWith(save(crypto.randomUUID(), null, { ...doc, beds: [{ ...bed, xCm: 1000 }] }), '23514');
  await rejectsWith(save(crypto.randomUUID(), null, null), '22023');
  await rejectsWith(save(id, 2, doc, crypto.randomUUID(), other), '42501');
  assert.deepEqual((await db.query('select * from public.list_garden_draft_creators($1)', [garden])).rows, [
    { user_id: owner, display_label: 'owner@example.test' },
  ]);
  assert.equal((await row('select version from public.gardens where id=$1', [garden])).version, 1);
});

test('draft creators are listed by account email even with a profile name, and a member who left is not listed', async () => {
  await db.as();
  await db.query(`update auth.users set raw_user_meta_data='{"display_name":"owner@example.test"}' where id=$1`, [
    editor,
  ]);
  await user(owner);
  await save(crypto.randomUUID());
  await user(editor);
  await save(crypto.randomUUID());
  const creators = async () =>
    (await db.query('select * from public.list_garden_draft_creators($1) order by display_label', [garden])).rows;
  assert.deepEqual(await creators(), [
    { user_id: editor, display_label: 'editor@example.test' },
    { user_id: owner, display_label: 'owner@example.test' },
  ]);
  await db.query('select public.leave_garden($1)', [garden]);
  await user(owner);
  assert.deepEqual(await creators(), [{ user_id: owner, display_label: 'owner@example.test' }]);
});

test('scheduling freezes the draft; later changes and deletion of the draft cannot change completion', async () => {
  const draft = await save(crypto.randomUUID()),
    request = crypto.randomUUID(),
    info = await review(draft);
  const activity = await plan(draft, { request, info });
  assert.deepEqual(activity.planned_snapshot, doc);
  assert.equal(activity.source_draft_id, draft.id);
  assert.equal(activity.source_draft_version, 1);
  assert.deepEqual(activity.work_items, checklist);
  assert.equal(activity.work_recap, 'Work');
  assert.equal(activity.last_request_actor, owner);
  assert.deepEqual(await plan(draft, { request, info }), activity);
  await rejectsWith(plan(draft, { request, info, title: 'Other' }), '22023');
  await save(draft.id, 1, { ...doc, name: 'Changed', beds: [{ ...bed, name: 'Changed herbs' }] });
  await rejectsWith(plan(draft, { info, type: 'care' }), '40001');
  await db.query('select public.delete_garden_draft($1,$2,2)', [garden, draft.id]);
  await db.query('select public.delete_garden_draft($1,$2,2)', [garden, draft.id]);
  const kept = await row('select * from public.garden_activities where id=$1', [activity.id]);
  assert.deepEqual(kept.planned_snapshot, doc);
  assert.equal(kept.source_draft_id, null);
  assert.equal(kept.source_draft_version, 1);
  await rejectsWith(complete(activity, { confirmed: false }), '22023');
  await rejectsWith(complete(activity, { version: 99 }), '40001');
  const doneRequest = crypto.randomUUID(),
    done = await complete(activity, { request: doneRequest });
  assert.equal(done.status, 'completed');
  assert.deepEqual(await complete(activity, { request: doneRequest }), done);
  const event = await row('select * from public.garden_records where id=$1', [done.completion_record_id]);
  assert.deepEqual(event.scene, doc);
  assert.equal(event.source_draft_id, null);
  assert.equal(event.source_draft_version, 1);
  assert.equal(event.kind, 'bed');
  assert.equal(event.bed_id, bed.id);
  assert.equal(event.title, activity.title);
  assert.equal(event.activity_planned_date.toISOString().slice(0, 10), today);
  assert.equal(event.record_date.toISOString().slice(0, 10), '2026-11-26');
});

test('rescheduling and cancellation retain frozen snapshots and optimistic checklist updates', async () => {
  const draft = await save(crypto.randomUUID()),
    activity = await plan(draft, { type: 'care' });
  await save(draft.id, 1, { ...doc, name: 'Newer draft' });
  const args = [
    garden,
    activity.id,
    1,
    crypto.randomUUID(),
    '2026-12-01',
    'Rescheduled',
    'Notes',
    'Progress',
    JSON.stringify([{ id: 'one', text: 'Done instruction', done: true }]),
    false,
  ];
  const revise = () => row('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', args);
  const revised = await revise();
  assert.deepEqual(revised.planned_snapshot, doc);
  assert.equal(revised.work_items[0].done, true);
  assert.equal(revised.version, 2);
  assert.equal(revised.title, 'Rescheduled');
  assert.equal(revised.notes, 'Notes');
  assert.equal(revised.work_recap, 'Progress');
  assert.equal(revised.activity_type, 'care');
  assert.deepEqual(await revise(), revised);
  args[5] = 'Other title';
  await rejectsWith(revise(), '22023');
  args[5] = 'Rescheduled';
  args[3] = crypto.randomUUID();
  await rejectsWith(revise(), '40001');
  args[2] = 2;
  args[9] = true;
  const cancelled = await revise();
  assert.equal(cancelled.status, 'cancelled');
  assert.deepEqual(cancelled.planned_snapshot, doc);
  await rejectsWith(complete(cancelled), '40001');
  for (const [index, value] of [
    [4, null],
    [5, ' '],
    [6, 'x'.repeat(2001)],
    [7, null],
    [8, JSON.stringify([{ id: 'one' }])],
    [9, null],
  ]) {
    const invalid = [...args];
    invalid[index] = value;
    invalid[3] = crypto.randomUUID();
    await rejectsWith(
      row('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', invalid),
      '22023',
    );
  }
});

test('recording is atomic, retry-safe and scoped; historical corrections preserve later records and drafts', async () => {
  const draft = await save(crypto.randomUUID()),
    id = crypto.randomUUID(),
    request = crypto.randomUUID();
  const event = await record(draft, { id, request });
  assert.deepEqual(await record(draft, { id, request }), event);
  await rejectsWith(record(draft, { id, request, title: 'Different' }), '22023');
  const later = await record(draft, { date: '2026-11-28', bed: 'a' });
  assert.equal(later.kind, 'bed');
  assert.deepEqual(later.scene, doc);
  await rejectsWith(record(draft, { bed: 'missing' }), '22023');
  const corrected = { ...doc, name: 'Corrected old record' };
  await db.query("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
    garden,
    event.id,
    1,
    crypto.randomUUID(),
    '2026-11-24',
    'Corrected',
    '',
    corrected,
    'layout',
    null,
  ]);
  assert.deepEqual((await row('select scene from public.garden_records where id=$1', [later.id])).scene, later.scene);
  assert.deepEqual((await row('select document from public.garden_drafts where id=$1', [draft.id])).document, doc);
});

test('RLS and RPCs deny outsiders, anonymous access, direct writes and cross-garden draft references', async () => {
  const draft = await save(crypto.randomUUID()),
    activity = await plan(draft, { type: 'care' }),
    info = await review(draft);
  await rejectsWith(db.query('update public.garden_drafts set title=$1 where id=$2', ['Unsafe', draft.id]), '42501');
  await rejectsWith(db.query('delete from public.garden_drafts where id=$1', [draft.id]), '42501');
  await rejectsWith(
    db.query('update public.garden_activities set title=$1 where id=$2', ['Unsafe', activity.id]),
    '42501',
  );
  await rejectsWith(db.query('delete from public.garden_activities where id=$1', [activity.id]), '42501');
  await user(outsider);
  assert.equal((await row('select count(*) from public.garden_drafts where garden_id=$1', [garden])).count, 0);
  assert.equal((await row('select count(*) from public.garden_activities where garden_id=$1', [garden])).count, 0);
  await rejectsWith(save(draft.id, 1), '42501');
  await rejectsWith(review(draft), '42501');
  await rejectsWith(plan(draft, { info, type: 'care' }), '42501');
  // The outsider's own garden cannot borrow a draft or an activity of another garden: in it they are gone.
  await rejectsWith(review(draft, other), 'P0002');
  await rejectsWith(plan(draft, { info, type: 'care', garden: other }), 'P0002');
  await rejectsWith(record(draft, { garden: other }), 'P0002');
  await rejectsWith(complete(activity), '42501');
  await rejectsWith(complete({ ...activity, garden_id: other }), 'P0002');
  await rejectsWith(db.query('select public.delete_garden_draft($1,$2,1)', [other, draft.id]), '42501');
  // Naming the draft under the outsider's own garden does not let them overwrite it.
  await rejectsWith(save(draft.id, 1, doc, crypto.randomUUID(), other), '42501');
  await user(owner);
  assert.deepEqual((await row('select document from public.garden_drafts where id=$1', [draft.id])).document, doc);
  await db.as(null, 'anon');
  await rejectsWith(db.query('select * from public.garden_drafts'), '42501');
  await rejectsWith(db.query('select * from public.garden_activities'), '42501');
  await rejectsWith(save(crypto.randomUUID()), '42501');
});

test('deleting a draft with a stale version is refused and keeps the draft', async () => {
  const draft = await save(crypto.randomUUID());
  await save(draft.id, 1, { ...doc, name: 'Changed' });
  await rejectsWith(db.query('select public.delete_garden_draft($1,$2,1)', [garden, draft.id]), '40001');
  assert.equal((await row('select version from public.garden_drafts where id=$1', [draft.id])).version, 2);
});

test('a bed completion that no longer fits the recorded garden rolls back and leaves its activity planned', async () => {
  const plot = await createGarden(owner, 'Conflict garden');
  const start = await save(crypto.randomUUID(), null, doc, crypto.randomUUID(), plot);
  await record(start, { garden: plot, date: '2026-11-20' });
  const proposed = await save(
    crypto.randomUUID(),
    null,
    { ...doc, beds: [{ ...bed, xCm: 150 }] },
    crypto.randomUUID(),
    plot,
  );
  const activity = await plan(proposed, { garden: plot });
  // Meanwhile a neighbour is recorded where the bed was going to move.
  const neighbour = await save(
    start.id,
    start.version,
    { ...doc, beds: [bed, { ...bed, id: 'b', name: 'Existing neighbour', xCm: 150 }] },
    crypto.randomUUID(),
    plot,
  );
  await record(neighbour, { garden: plot, date: '2026-11-22' });
  const count = await row('select count(*) from public.garden_records where garden_id=$1', [plot]);
  await rejectsWith(complete(activity), 'P4511');
  assert.equal((await row('select status from public.garden_activities where id=$1', [activity.id])).status, 'planned');
  assert.deepEqual(await row('select count(*) from public.garden_records where garden_id=$1', [plot]), count);
  // The move cannot be scheduled again while it does not fit.
  await db.query('select public.unplan_garden_activity($1,$2,$3,$4,$5)', [
    plot,
    proposed.id,
    proposed.version,
    activity.id,
    activity.version,
  ]);
  await rejectsWith(plan(proposed, { garden: plot }), 'P4511');
});

// From here on every stored layout fails the layout check, so only a step that writes a layout runs it.
async function refuseEveryLayout() {
  await db.as();
  await db.exec(`create or replace function private.valid_scene(scene jsonb) returns boolean
    language sql immutable set search_path = '' as $$ select false $$`);
  await user(owner);
}

// Writing another layout in a layout column, as the superuser, still runs the check.
async function rewriteRefused(table, column, id) {
  await db.as();
  const other = `jsonb_set(${column}, '{name}', '"Another garden"')`;
  await rejectsWith(db.query(`update public.${table} set ${column} = ${other} where id = $1`, [id]), '23514');
  await user(owner);
}

const revise = (activity, cancel = false) =>
  row('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
    garden,
    activity.id,
    activity.version,
    crypto.randomUUID(),
    today,
    'Renamed',
    '',
    'Work',
    JSON.stringify(checklist),
    cancel,
  ]);

const setClosed = async (draft, closed) =>
  row('select * from public.set_garden_draft_closed($1,$2,$3,$4)', [
    garden,
    draft.id,
    (await row('select version from public.garden_drafts where id=$1', [draft.id])).version,
    closed,
  ]);

test('closing a draft checks the version that was loaded', async () => {
  const draft = await save(crypto.randomUUID());
  const close = (current, closed) =>
    row(
      `select * from public.set_garden_draft_closed(p_garden_id => $1, p_draft_id => $2, p_expected_version => $3,
          p_closed => $4)`,
      [garden, current.id, current.version, closed],
    );
  await rejectsWith(close({ ...draft, version: draft.version + 1 }, true), '40001');
  await rejectsWith(close({ id: crypto.randomUUID(), version: 1 }, true), 'P0002');
  // Open with nothing done: closing is refused for that reason, not as a conflict.
  await rejectsWith(close(draft, true), 'P4523');
});

test('a draft or an activity that is gone answers P0002', async () => {
  const missing = { id: crypto.randomUUID(), version: 1 };
  await rejectsWith(review(missing), 'P0002');
  await rejectsWith(revise(missing), 'P0002');
});

test('an activity’s copy of the draft is checked when it is stored, not when the activity is revised or cancelled', async () => {
  const draft = await save(crypto.randomUUID()),
    activity = await plan(draft);
  await refuseEveryLayout();
  const revised = await revise(activity);
  assert.equal(revised.title, 'Renamed');
  assert.equal((await revise(revised, true)).status, 'cancelled');
  // Another layout would be checked. The guard that keeps scheduled work as scheduled refuses it
  // first, so it is taken off for the attempt.
  await db.as();
  await db.exec('alter table public.garden_activities disable trigger garden_activities_protect');
  await rewriteRefused('garden_activities', 'planned_snapshot', activity.id);
});

test('a draft’s layout is checked when it is saved, not when the draft is closed, reopened or deleted', async () => {
  const draft = await save(crypto.randomUUID()),
    done = await complete(await plan(draft));
  await refuseEveryLayout();
  await rejectsWith(save(draft.id, draft.version, { ...doc, name: 'Another garden' }), '23514');
  assert.notEqual((await setClosed(draft, true)).closed_at, null);
  assert.equal((await setClosed(draft, false)).closed_at, null);
  // Deleting the draft clears its id on the activity and on the record it completed.
  await db.query('select public.delete_garden_draft($1,$2,$3)', [garden, draft.id, draft.version]);
  assert.equal(
    (await row('select source_draft_id from public.garden_activities where id=$1', [done.id])).source_draft_id,
    null,
  );
  assert.equal(
    (await row('select source_draft_id from public.garden_records where id=$1', [done.completion_record_id]))
      .source_draft_id,
    null,
  );
});

test('a record’s layout is checked when it is written, not when the record is deleted', async () => {
  const event = await record(await save(crypto.randomUUID()));
  await refuseEveryLayout();
  await db.query('select public.delete_garden_record($1,$2,$3,$4)', [
    garden,
    event.id,
    event.version,
    crypto.randomUUID(),
  ]);
  assert.notEqual((await row('select deleted_at from public.garden_records where id=$1', [event.id])).deleted_at, null);
  await rewriteRefused('garden_records', 'scene', event.id);
});

test('a bed record lists the bed’s name as recorded, and a correction that renames the bed renames it', async () => {
  const event = await record(await save(crypto.randomUUID()), { bed: bed.id });
  const listed = async () =>
    (await row('select bed_name from public.garden_record_summaries where id=$1', [event.id])).bed_name;
  assert.equal(await listed(), 'Herbs');
  await row("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
    garden,
    event.id,
    event.version,
    crypto.randomUUID(),
    '2026-11-24',
    'Done',
    '',
    { ...doc, beds: [{ ...bed, name: 'Kitchen herbs' }] },
    'bed',
    bed.id,
  ]);
  assert.equal(await listed(), 'Kitchen herbs');
});
