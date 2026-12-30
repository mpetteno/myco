import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222';

const outsider = '33333333-3333-4333-8333-333333333333';

const firstId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  secondId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const backdatedId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const layer = { id: 'straw-layer', material: { id: 'straw', name: 'Straw', version: 1, notes: '' } };
const planted = { ...bed, areaPlan: patternPlan(patternArea('single', { mulch: [layer] })) };
const layout = (beds = [planted]) => ({ name: 'Existing garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds });
let db, gardenId, firstDraft;

// A garden shared with the editor and its first draft; each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'outsider@example.test' },
  });
  await seedCatalogue(db);
  await db.as(owner);
  gardenId = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Existing garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
  firstDraft = await saveDraft(layout());
  return { db, gardenId, firstDraft };
});

beforeEach(async () => ({ db, gardenId, firstDraft } = await setup()));
afterEach(() => db.close());

const saveDraft = async (document, current) =>
  (
    await db.query('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      gardenId,
      current?.id ?? crypto.randomUUID(),
      current?.version ?? null,
      crypto.randomUUID(),
      'Plan',
      document,
    ])
  ).rows[0];

// The record id doubles as the request id, as a client retrying a lost response would send it.
// The owner records the first draft as the first record.
async function recordFirst() {
  await db.as(owner);
  return (await record(firstId, firstDraft, '2026-02-10', ' Prepared beds ', ' First layout ')).rows[0];
}

// The editor moves the bed in the first draft, which makes its version 1 stale.
async function moveDraft() {
  await db.as(editor);
  return saveDraft(layout([{ ...planted, xCm: 20 }]), firstDraft);
}

const record = (id, draft, date = '2026-02-10', title = 'Layout update', notes = '') =>
  db.query("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
    gardenId,
    draft.id,
    draft.version,
    id,
    id,
    date,
    title,
    notes,
    null,
  ]);

test('history starts empty, explicitly records the complete draft layout and leaves the draft unchanged', async () => {
  await db.as(owner);
  assert.equal((await db.query('select count(*) from public.garden_records')).rows[0].count, 0);
  const event = await recordFirst();
  assert.equal(event.title, 'Prepared beds');
  assert.equal(event.notes, 'First layout');
  assert.equal(event.actor_id, owner);
  assert.equal(event.kind, 'layout');
  assert.equal(event.bed_id, null);
  assert.equal(event.source_draft_id, firstDraft.id);
  assert.equal(event.source_draft_version, 1);
  assert.deepEqual(event.scene, layout());
  assert.equal((await db.query('select version from public.gardens where id=$1', [gardenId])).rows[0].version, 1);
  assert.equal(
    (await db.query('select version from public.garden_drafts where id=$1', [firstDraft.id])).rows[0].version,
    1,
  );
});

test('the turns a draft plants an area in are not part of what is recorded', async () => {
  await db.as(owner);
  const area = patternArea('single', { mulch: [layer] });
  const succession = { turns: 3, intervalDays: 10, turned: true };
  const inTurns = { ...area, succession };
  const draft = await saveDraft(layout([{ ...bed, areaPlan: patternPlan(inTurns) }]), firstDraft);
  assert.deepEqual(draft.document.beds[0].areaPlan.areas[0].succession, succession);
  const event = (await record(firstId, draft)).rows[0];
  assert.deepEqual(event.scene, layout());
  await db.exec('reset role');
  await rejectsWith(
    db.query('update public.garden_records set scene=$1 where id=$2', [draft.document, firstId]),
    '23514',
  );
});

test('shared editors record several records on one day and backdated ones without rewriting earlier or later states', async () => {
  await recordFirst();
  const movedDraft = await moveDraft();
  assert.equal(
    (await db.query('select count(*) from public.garden_records')).rows[0].count,
    1,
    'saving a draft does not create records',
  );
  const second = (await record(secondId, movedDraft, '2026-02-10', 'Moved bed')).rows[0];
  const backdated = (await record(backdatedId, movedDraft, '2026-02-09', 'Earlier layout entry')).rows[0];
  assert.equal(second.actor_id, editor);
  assert.equal(second.scene.beds[0].xCm, 20);
  assert.ok(backdated.record_order > second.record_order);
  const ordered = (await db.query('select id from public.garden_records order by record_date,record_order')).rows.map(
    (row) => row.id,
  );
  assert.deepEqual(ordered, [backdatedId, firstId, secondId]);
  const original = (await db.query('select scene from public.garden_records where id=$1', [firstId])).rows[0].scene;
  assert.equal(original.beds[0].xCm, 0);
  const summaries = (
    await db.query('select id,bed_name,kind from public.garden_record_summaries order by record_date,record_order')
  ).rows;
  assert.deepEqual(
    summaries.map((row) => [row.id, row.kind, row.bed_name]),
    ordered.map((id) => [id, 'layout', null]),
  );
});

test('records cannot be forged, edited or deleted through the browser and stale drafts are rejected', async () => {
  await recordFirst();
  const movedDraft = await moveDraft();
  await db.as(owner);
  await rejectsWith(
    db.query(
      "insert into public.garden_records(id,garden_id,record_date,title,scene) values(gen_random_uuid(),$1,current_date,'Forged',$2)",
      [gardenId, layout()],
    ),
    '42501',
  );
  await rejectsWith(db.query("update public.garden_records set title='Changed' where id=$1", [firstId]), '42501');
  await rejectsWith(db.query('delete from public.garden_records where id=$1', [firstId]), '42501');
  await rejectsWith(record(crypto.randomUUID(), firstDraft), '40001');
  for (const [date, title, notes] of [
    [null, 'Entry', ''],
    ['infinity', 'Entry', ''],
    ['2026-02-10', ' ', ''],
    ['2026-02-10', 'x'.repeat(121), ''],
    ['2026-02-10', 'Entry', 'x'.repeat(2001)],
  ])
    await rejectsWith(record(crypto.randomUUID(), movedDraft, date, title, notes), '22023');
  await rejectsWith(record(crypto.randomUUID(), movedDraft, '9999-12-31'), 'P4522');
});

test('retrying a committed request returns the original record without duplicates, even after later saves', async () => {
  await recordFirst();
  const movedDraft = await moveDraft();
  await db.as(owner);
  await record(secondId, movedDraft, '2026-02-10', 'Moved bed');
  const replay = (await record(firstId, firstDraft, '2026-02-10', 'Prepared beds', 'First layout')).rows[0];
  assert.equal(replay.source_draft_version, 1);
  assert.equal(replay.scene.beds[0].xCm, 0);
  assert.equal((await db.query('select count(*) from public.garden_records')).rows[0].count, 2);
  await rejectsWith(record(firstId, firstDraft, '2026-02-10', 'Different request'), '22023');
  await rejectsWith(record(firstId, movedDraft, '2026-02-10', 'Prepared beds', 'First layout'), '22023');
  // Another member cannot take over the request.
  await db.as(editor);
  await rejectsWith(record(firstId, firstDraft, '2026-02-10', 'Prepared beds', 'First layout'), '22023');
});

test('outsiders, anonymous users and revoked members cannot read or append garden history', async () => {
  await recordFirst();
  const movedDraft = await moveDraft();
  await db.as(outsider);
  assert.equal((await db.query('select id from public.garden_records')).rows.length, 0);
  assert.equal((await db.query('select id from public.garden_record_summaries')).rows.length, 0);
  await rejectsWith(record(crypto.randomUUID(), movedDraft), '42501');
  await db.as(owner);
  await db.query('select public.unshare_garden($1,$2)', [gardenId, editor]);
  await db.as(editor);
  assert.equal((await db.query('select id from public.garden_records')).rows.length, 0);
  await rejectsWith(record(crypto.randomUUID(), movedDraft), '42501');
  await db.as(null, 'anon');
  await rejectsWith(db.query('select id from public.garden_records'), '42501');
  await rejectsWith(db.query('select id from public.garden_record_summaries'), '42501');
  await rejectsWith(record(crypto.randomUUID(), movedDraft), '42501');
});
