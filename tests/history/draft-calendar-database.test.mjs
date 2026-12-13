import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';

import { seedCatalogue } from '../catalogue/catalogue-fixture.mjs';
import { actAs, createDatabase } from '../support/database.mjs';

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';
const bed = { id: 'a', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };
const doc = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed] };
const empty = { ...doc, beds: [] };
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
const today = '2026-11-25';
let db, garden, other;
const user = (id) => actAs(db, id);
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
  (await row('select public.review_garden_draft($1,$2,$3,$4) as info', [gardenId, draft.id, draft.version, today]))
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
    today,
    info.baseId,
    info.baseVersion,
    options.request ?? crypto.randomUUID(),
    JSON.stringify([work(options)]),
  ]);
}
const complete = (task, options = {}) =>
  row('select * from public.complete_garden_activity($1,$2,$3,$4,$5,$6,$7)', [
    task.garden_id,
    task.id,
    options.version ?? task.version,
    options.request ?? crypto.randomUUID(),
    options.date ?? '2026-11-26',
    'Done',
    options.confirmed ?? true,
  ]);
const record = (draft, options = {}) =>
  row('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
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

before(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'outsider@example.test' },
  });
  await seedCatalogue(db);
  await user(outsider);
  other = await createGarden(outsider, 'Other');
  await user(owner);
  garden = await createGarden(owner, 'Garden');
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
});
after(() => db.close());

test('independent drafts have optimistic versions, payload-aware retries, validation and editor access', async () => {
  const id = crypto.randomUUID(),
    request = crypto.randomUUID(),
    draft = await save(id, null, doc, request);
  assert.equal(draft.version, 1);
  assert.deepEqual(draft.document, doc);
  assert.equal(draft.created_by, owner);
  assert.deepEqual(await save(id, null, doc, request), draft);
  await assert.rejects(save(id, null, { ...doc, name: 'Wrong' }, request), (e) => e.code === '22023');
  await assert.rejects(save(crypto.randomUUID(), 1), (e) => e.code === 'P0002');
  await user(editor);
  // Another member cannot replay the owner's request: it is an ordinary, stale save.
  await assert.rejects(save(id, null, doc, request), (e) => e.code === '40001');
  const revised = await save(id, 1, { ...doc, name: 'Alternative' });
  assert.equal(revised.version, 2);
  await assert.rejects(save(id, 1), (e) => e.code === '40001');
  await assert.rejects(
    save(crypto.randomUUID(), null, { ...doc, beds: [{ ...bed, xCm: 1000 }] }),
    (e) => e.code === '22023',
  );
  await assert.rejects(save(crypto.randomUUID(), null, null), (e) => e.code === '22023');
  await assert.rejects(save(id, 2, doc, crypto.randomUUID(), other), (e) => e.code === '42501');
  assert.deepEqual((await db.query('select * from public.list_garden_draft_creators($1)', [garden])).rows, [
    { user_id: owner, display_label: 'owner@example.test' },
  ]);
  assert.equal((await row('select version from public.gardens where id=$1', [garden])).version, 1);
  await user(owner);
});

test('scheduling freezes the draft; later changes and deletion of the draft cannot change completion', async () => {
  const draft = await save(crypto.randomUUID()),
    request = crypto.randomUUID(),
    info = await review(draft);
  const task = await plan(draft, { request, info });
  assert.deepEqual(task.planned_snapshot, doc);
  assert.equal(task.source_draft_id, draft.id);
  assert.equal(task.source_draft_version, 1);
  assert.deepEqual(task.work_items, checklist);
  assert.equal(task.work_recap, 'Work');
  assert.equal(task.created_by, owner);
  assert.deepEqual(await plan(draft, { request, info }), task);
  await assert.rejects(plan(draft, { request, info, title: 'Other' }), (e) => e.code === '22023');
  await save(draft.id, 1, { ...doc, name: 'Changed', beds: [{ ...bed, name: 'Changed herbs' }] });
  await assert.rejects(plan(draft, { info, type: 'care' }), (e) => e.code === '40001');
  await db.query('select public.delete_garden_draft($1,$2,2)', [garden, draft.id]);
  await db.query('select public.delete_garden_draft($1,$2,2)', [garden, draft.id]);
  const kept = await row('select * from public.garden_activities where id=$1', [task.id]);
  assert.deepEqual(kept.planned_snapshot, doc);
  assert.equal(kept.source_draft_id, null);
  assert.equal(kept.source_draft_version, 1);
  await assert.rejects(complete(task, { confirmed: false }), (e) => e.code === '22023');
  await assert.rejects(complete(task, { version: 99 }), (e) => e.code === '40001');
  const doneRequest = crypto.randomUUID(),
    done = await complete(task, { request: doneRequest });
  assert.equal(done.status, 'completed');
  assert.deepEqual(await complete(task, { request: doneRequest }), done);
  const event = await row('select * from public.garden_records where id=$1', [done.completion_record_id]);
  assert.deepEqual(event.scene, doc);
  assert.equal(event.source_draft_id, null);
  assert.equal(event.source_draft_version, 1);
  assert.equal(event.kind, 'bed');
  assert.equal(event.bed_id, bed.id);
  assert.equal(event.title, task.title);
  assert.equal(event.planned_date.toISOString().slice(0, 10), today);
  assert.equal(event.record_date.toISOString().slice(0, 10), '2026-11-26');
});

test('rescheduling and cancellation retain frozen snapshots and optimistic checklist updates', async () => {
  const draft = await save(crypto.randomUUID()),
    task = await plan(draft, { type: 'care' });
  await save(draft.id, 1, { ...doc, name: 'Newer draft' });
  const args = [
    garden,
    task.id,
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
  await assert.rejects(revise(), (e) => e.code === '22023');
  args[5] = 'Rescheduled';
  args[3] = crypto.randomUUID();
  await assert.rejects(revise(), (e) => e.code === '40001');
  args[2] = 2;
  args[9] = true;
  const cancelled = await revise();
  assert.equal(cancelled.status, 'cancelled');
  assert.deepEqual(cancelled.planned_snapshot, doc);
  await assert.rejects(complete(cancelled), (e) => e.code === '40001');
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
    await assert.rejects(
      row('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', invalid),
      (e) => e.code === '22023',
    );
  }
});

test('recording is atomic, retry-safe and scoped; historical corrections preserve later records and drafts', async () => {
  const draft = await save(crypto.randomUUID()),
    id = crypto.randomUUID(),
    request = crypto.randomUUID();
  const event = await record(draft, { id, request });
  assert.deepEqual(await record(draft, { id, request }), event);
  await assert.rejects(record(draft, { id, request, title: 'Different' }), (e) => e.code === '40001');
  const later = await record(draft, { date: '2026-11-28', bed: 'a' });
  assert.equal(later.kind, 'bed');
  assert.deepEqual(later.scene, doc);
  await assert.rejects(record(draft, { bed: 'missing' }), (e) => e.code === '22023');
  const corrected = { ...doc, name: 'Corrected old record' };
  await db.query('select * from public.save_garden_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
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
  await user(owner);
  const draft = await save(crypto.randomUUID()),
    task = await plan(draft, { type: 'care' }),
    info = await review(draft);
  await assert.rejects(
    db.query('update public.garden_drafts set title=$1 where id=$2', ['Unsafe', draft.id]),
    (e) => e.code === '42501',
  );
  await assert.rejects(db.query('delete from public.garden_drafts where id=$1', [draft.id]), (e) => e.code === '42501');
  await assert.rejects(
    db.query('update public.garden_activities set title=$1 where id=$2', ['Unsafe', task.id]),
    (e) => e.code === '42501',
  );
  await assert.rejects(
    db.query('delete from public.garden_activities where id=$1', [task.id]),
    (e) => e.code === '42501',
  );
  await user(outsider);
  assert.equal((await row('select count(*) from public.garden_drafts where garden_id=$1', [garden])).count, 0);
  assert.equal((await row('select count(*) from public.garden_activities where garden_id=$1', [garden])).count, 0);
  await assert.rejects(save(draft.id, 1), (e) => e.code === '42501');
  await assert.rejects(review(draft), (e) => e.code === '42501');
  await assert.rejects(plan(draft, { info, type: 'care' }), (e) => e.code === '42501');
  // The outsider's own garden cannot borrow a draft or an activity of another garden.
  await assert.rejects(review(draft, other), (e) => e.code === '42501');
  await assert.rejects(plan(draft, { info, type: 'care', garden: other }), (e) => e.code === '42501');
  await assert.rejects(record(draft, { garden: other }), (e) => e.code === '42501');
  await assert.rejects(complete(task), (e) => e.code === '42501');
  await assert.rejects(complete({ ...task, garden_id: other }), (e) => e.code === 'P0002');
  await assert.rejects(
    db.query('select public.delete_garden_draft($1,$2,1)', [other, draft.id]),
    (e) => e.code === '42501',
  );
  await actAs(db, null, 'anon');
  await assert.rejects(db.query('select * from public.garden_drafts'), (e) => e.code === '42501');
  await assert.rejects(db.query('select * from public.garden_activities'), (e) => e.code === '42501');
  await assert.rejects(save(crypto.randomUUID()), (e) => e.code === '42501');
  await user(owner);
});

test('a bed completion that no longer fits the recorded garden rolls back and leaves its activity planned', async () => {
  await user(owner);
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
  const task = await plan(proposed, { garden: plot });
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
  await assert.rejects(complete(task), (e) => e.code === 'P4511');
  assert.equal((await row('select status from public.garden_activities where id=$1', [task.id])).status, 'planned');
  assert.deepEqual(await row('select count(*) from public.garden_records where garden_id=$1', [plot]), count);
  // The move cannot be scheduled again while it does not fit.
  await db.query('select public.unplan_garden_activity($1,$2,$3,$4,$5)', [
    plot,
    proposed.id,
    proposed.version,
    task.id,
    task.version,
  ]);
  await assert.rejects(plan(proposed, { garden: plot }), (e) => e.code === 'P4511');
});
