import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { actAs, createDatabase } from '../../support/database.mjs';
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
let db, gardenId, firstDraft, movedDraft;

before(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'outsider@example.test' },
  });
  await seedCatalogue(db);
  await asUser(owner);
  gardenId = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Existing garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
  firstDraft = await saveDraft(layout());
});

after(() => db.close());
const asUser = (id) => actAs(db, id);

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
const record = (id, draft, date = '2026-02-10', title = 'Layout update', notes = '') =>
  db.query('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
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

const denied = (promise) => assert.rejects(promise, (error) => error.code === '42501');

test('history starts empty, explicitly records the complete draft layout and leaves the draft unchanged', async () => {
  await asUser(owner);
  assert.equal((await db.query('select count(*) from public.garden_records')).rows[0].count, 0);
  const event = (await record(firstId, firstDraft, '2026-02-10', ' Prepared beds ', ' First layout ')).rows[0];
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

test('shared editors record several records on one day and backdated ones without rewriting earlier or later states', async () => {
  await asUser(editor);
  movedDraft = await saveDraft(layout([{ ...planted, xCm: 20 }]), firstDraft);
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
  await asUser(owner);
  await denied(
    db.query(
      "insert into public.garden_records(id,garden_id,record_date,title,scene) values(gen_random_uuid(),$1,current_date,'Forged',$2)",
      [gardenId, layout()],
    ),
  );
  await denied(db.query("update public.garden_records set title='Changed' where id=$1", [firstId]));
  await denied(db.query('delete from public.garden_records where id=$1', [firstId]));
  await assert.rejects(record(crypto.randomUUID(), firstDraft), (error) => error.code === '40001');
  for (const [date, title, notes] of [
    [null, 'Entry', ''],
    ['infinity', 'Entry', ''],
    ['2026-02-10', ' ', ''],
    ['2026-02-10', 'x'.repeat(121), ''],
    ['2026-02-10', 'Entry', 'x'.repeat(2001)],
  ])
    await assert.rejects(
      record(crypto.randomUUID(), movedDraft, date, title, notes),
      (error) => error.code === '22023',
    );
  await assert.rejects(record(crypto.randomUUID(), movedDraft, '9999-12-31'), (error) => error.code === 'P4522');
});

test('retrying a committed request returns the original record without duplicates, even after later saves', async () => {
  await asUser(owner);
  const replay = (await record(firstId, firstDraft, '2026-02-10', 'Prepared beds', 'First layout')).rows[0];
  assert.equal(replay.source_draft_version, 1);
  assert.equal(replay.scene.beds[0].xCm, 0);
  assert.equal((await db.query('select count(*) from public.garden_records')).rows[0].count, 3);
  await assert.rejects(
    record(firstId, firstDraft, '2026-02-10', 'Different request'),
    (error) => error.code === '40001',
  );
  await assert.rejects(
    record(firstId, movedDraft, '2026-02-10', 'Prepared beds', 'First layout'),
    (error) => error.code === '40001',
  );
  // Another member cannot take over the request.
  await asUser(editor);
  await assert.rejects(
    record(firstId, firstDraft, '2026-02-10', 'Prepared beds', 'First layout'),
    (error) => error.code === '40001',
  );
});

test('outsiders, anonymous users and revoked members cannot read or append garden history', async () => {
  await asUser(outsider);
  assert.equal((await db.query('select id from public.garden_records')).rows.length, 0);
  assert.equal((await db.query('select id from public.garden_record_summaries')).rows.length, 0);
  await denied(record(crypto.randomUUID(), movedDraft));
  await asUser(owner);
  await db.query('select public.unshare_garden($1,$2)', [gardenId, editor]);
  await asUser(editor);
  assert.equal((await db.query('select id from public.garden_records')).rows.length, 0);
  await denied(record(crypto.randomUUID(), movedDraft));
  await actAs(db, null, 'anon');
  await denied(db.query('select id from public.garden_records'));
  await denied(db.query('select id from public.garden_record_summaries'));
  await denied(record(crypto.randomUUID(), movedDraft));
});
