import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';

const firstId = crypto.randomUUID(),
  laterId = crypto.randomUUID(),
  bedRecordId = crypto.randomUUID();

const newId = crypto.randomUUID(),
  newRequest = crypto.randomUUID(),
  correctionRequest = crypto.randomUUID();

const other = { ...bed, id: 'bed-b', name: 'Bed B', xCm: 200 };
const original = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed, other] };
const corrected = { ...original, beds: [{ ...bed, name: 'Corrected first bed' }, other] };
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
let db, gardenId, laterBefore, bedBefore;
const one = async (sql, args) => (await db.query(sql, args)).rows[0];
const record = (id) => one('select * from public.garden_records where id=$1', [id]);

const createGarden = async (name) =>
  (
    await one(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, name, location],
    )
  ).id;

const saveDraft = (garden, document, current) =>
  one('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
    garden,
    current?.id ?? crypto.randomUUID(),
    current?.version ?? null,
    crypto.randomUUID(),
    'Plan',
    document,
  ]);

const recordDraft = (draft, id, date, title, bedId = null) =>
  one("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
    draft.garden_id,
    draft.id,
    draft.version,
    id,
    crypto.randomUUID(),
    date,
    title,
    '',
    bedId,
  ]);

const save = (
  id,
  version,
  request,
  date,
  document,
  title = 'Past edit',
  kind = 'layout',
  bedId = null,
  garden = gardenId,
) =>
  db.query("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
    garden,
    id,
    version,
    request,
    date,
    title,
    'Notes',
    document,
    kind,
    bedId,
  ]);

const remove = (id, version, request = crypto.randomUUID(), garden = gardenId) =>
  db.query('select public.delete_garden_record($1,$2,$3,$4)', [garden, id, version, request]);

// The owner's correction of the first record, which makes it version 2.
const correctFirst = () => save(firstId, 1, correctionRequest, '2026-01-02', corrected, 'Corrected entry');

const gardenVersion = async () => (await one('select version from public.gardens where id=$1', [gardenId])).version;

// A garden shared with the editor, with a first layout record, a bed record and a later
// layout record; each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'outsider@example.test' },
  });
  await seedCatalogue(db);
  await db.as(owner);
  gardenId = await createGarden('Garden');
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
  const draft = await saveDraft(gardenId, original);
  await recordDraft(draft, firstId, '2026-01-01', 'First');
  const proposal = await saveDraft(
    gardenId,
    {
      ...original,
      beds: [
        { ...bed, name: 'Planted A' },
        { ...other, name: 'Future B proposal' },
      ],
    },
    draft,
  );
  await recordDraft(proposal, bedRecordId, '2026-02-01', 'Plant A', bed.id);
  await recordDraft(proposal, laterId, '2026-03-01', 'Later');
  laterBefore = await record(laterId);
  bedBefore = await record(bedRecordId);
  return { db, gardenId, laterBefore, bedBefore };
});

beforeEach(async () => {
  ({ db, gardenId, laterBefore, bedBefore } = await setup());
  await db.as(owner);
});

afterEach(() => db.close());

test('a bed record keeps the other beds as they were recorded, not as the draft proposes them', async () => {
  assert.equal(bedBefore.kind, 'bed');
  assert.equal(bedBefore.bed_id, bed.id);
  assert.equal(bedBefore.scene.beds.find((item) => item.id === 'bed-b').name, 'Bed B');
  assert.equal(bedBefore.scene.beds.find((item) => item.id === 'bed-a').name, 'Planted A');
  assert.equal(laterBefore.scene.beds.find((item) => item.id === 'bed-b').name, 'Future B proposal');
  assert.equal(
    (await one('select bed_name from public.garden_record_summaries where id=$1', [bedRecordId])).bed_name,
    'Planted A',
  );
});

test('inserting a past record and retrying it changes neither later records nor the garden', async () => {
  const before = await gardenVersion();
  const saved = (await save(newId, null, newRequest, '2026-01-15', corrected)).rows[0];
  assert.deepEqual((await save(newId, null, newRequest, '2026-01-15', corrected)).rows[0], saved);
  await rejectsWith(save(newId, null, newRequest, '2026-01-16', corrected), '22023');
  await rejectsWith(save(newId, null, crypto.randomUUID(), '2026-01-15', corrected), '40001');
  await rejectsWith(save(crypto.randomUUID(), 1, crypto.randomUUID(), '2026-01-15', corrected), 'P0002');
  assert.deepEqual(await record(bedRecordId), bedBefore);
  assert.deepEqual(await record(laterId), laterBefore);
  assert.equal(await gardenVersion(), before);
  assert.equal((await one('select count(*) from public.garden_records where id=$1', [newId])).count, 1);
});

test('a new past bed record merges only its target into the recorded state on its chosen date', async () => {
  const id = crypto.randomUUID(),
    request = crypto.randomUUID();
  const proposal = {
    ...original,
    beds: [
      { ...bed, name: 'Past target bed' },
      { ...other, name: 'Unrecorded other proposal' },
    ],
  };
  const saved = (await save(id, null, request, '2026-01-20', proposal, 'Past bed', 'bed', bed.id)).rows[0];
  assert.equal(saved.scene.beds.find((item) => item.id === other.id).name, 'Bed B');
  assert.equal(saved.scene.beds.find((item) => item.id === bed.id).name, 'Past target bed');
  assert.deepEqual((await save(id, null, request, '2026-01-20', proposal, 'Past bed', 'bed', bed.id)).rows[0], saved);
  assert.deepEqual(await record(bedRecordId), bedBefore);
  assert.deepEqual(await record(laterId), laterBefore);
});

test('record corrections save a revision copy and preserve later records', async () => {
  const old = await record(firstId);
  const saved = (await save(firstId, 1, correctionRequest, '2026-01-02', corrected, 'Corrected entry')).rows[0];
  assert.equal(saved.version, 2);
  assert.equal(saved.source_draft_version, old.source_draft_version);
  assert.equal(saved.last_request_actor, owner);
  assert.deepEqual(saved.scene, corrected);
  await db.as();
  const audit = await one('select * from public.garden_record_revisions where record_id=$1', [firstId]);
  assert.equal(audit.action, 'correction');
  assert.equal(audit.corrected_by, owner);
  assert.equal(audit.version, 1);
  assert.equal(audit.previous_record.title, 'First');
  assert.deepEqual(audit.previous_record.scene, original);
  assert.deepEqual(await record(bedRecordId), bedBefore);
  assert.deepEqual(await record(laterId), laterBefore);
});

test('the recovery log is only written: no member reads it, and it holds no garden id', async () => {
  await correctFirst();
  for (const member of [owner, editor]) {
    await db.as(member);
    await rejectsWith(db.query('select * from public.garden_record_revisions'), '42501');
  }
  await db.as();
  const copies = 'select count(*)::int as n from public.garden_record_revisions where record_id=$1';
  assert.equal((await one(copies, [firstId])).n, 1);
  const columns = await db.query(
    `select column_name from information_schema.columns
      where table_schema='public' and table_name='garden_record_revisions' order by ordinal_position`,
  );
  assert.deepEqual(
    columns.rows.map((row) => row.column_name),
    ['record_id', 'version', 'previous_record', 'action', 'corrected_at', 'corrected_by'],
  );
});

test('stale edits and reused request IDs cannot overwrite a correction, and retries do not add revisions', async () => {
  await correctFirst();
  await rejectsWith(save(firstId, 1, crypto.randomUUID(), '2026-01-02', original), '40001');
  assert.equal(
    (await save(firstId, 1, correctionRequest, '2026-01-02', corrected, 'Corrected entry')).rows[0].version,
    2,
  );
  await rejectsWith(save(firstId, 2, correctionRequest, '2026-01-02', original), '22023');
  await db.as();
  assert.equal(
    (await one('select count(*) from public.garden_record_revisions where record_id=$1', [firstId])).count,
    1,
  );
});

test('a bed record correction changes only its own bed and leaves the garden and later records alone', async () => {
  const before = await gardenVersion(),
    document = structuredClone(bedBefore.scene);
  document.beds.find((item) => item.id === bed.id).areaPlan = patternPlan(patternArea('single'));
  const elsewhere = structuredClone(document);
  elsewhere.beds.find((item) => item.id === other.id).name = 'Renamed elsewhere';
  await rejectsWith(
    save(bedRecordId, 1, crypto.randomUUID(), '2026-02-03', elsewhere, 'Correct planting', 'bed', bed.id),
    '22023',
  );
  await rejectsWith(
    save(
      bedRecordId,
      1,
      crypto.randomUUID(),
      '2026-02-03',
      { ...document, name: 'Renamed garden' },
      'Correct planting',
      'bed',
      bed.id,
    ),
    '22023',
  );
  await rejectsWith(
    save(
      bedRecordId,
      1,
      crypto.randomUUID(),
      '2026-02-03',
      { ...document, dimensions: { ...document.dimensions, widthCm: document.dimensions.widthCm + 100 } },
      'Correct planting',
      'bed',
      bed.id,
    ),
    '22023',
  );
  const saved = (
    await save(bedRecordId, 1, crypto.randomUUID(), '2026-02-03', document, 'Correct planting', 'bed', bed.id)
  ).rows[0];
  assert.equal(saved.title, 'Correct planting');
  assert.equal(saved.record_date.toISOString().slice(0, 10), '2026-02-03');
  assert.equal(saved.notes, 'Notes');
  assert.equal(saved.kind, 'bed');
  assert.deepEqual(saved.scene, document);
  assert.equal(await gardenVersion(), before);
  assert.deepEqual(await record(laterId), laterBefore);
});

test('invalid geometry, planting, dates and changes of record scope roll back atomically', async () => {
  await correctFirst();
  const before = await record(firstId);
  for (const document of [
    { ...original, dimensions: { widthCm: 0, lengthCm: 500 } },
    { ...original, beds: [bed, { ...other, xCm: 5 }] },
    { ...original, beds: [{ ...bed, areaPlan: { ...patternPlan(patternArea('single')), version: 5 } }] },
    { ...original, beds: [{ ...bed, areaPlan: patternPlan(patternArea('single', { widthCm: 105 })) }] },
  ]) {
    await rejectsWith(save(firstId, 2, crypto.randomUUID(), '2026-01-02', document), '22023');
  }
  for (const date of [null, 'infinity'])
    await rejectsWith(save(firstId, 2, crypto.randomUUID(), date, corrected), '22023');
  await rejectsWith(
    save(firstId, 2, crypto.randomUUID(), '2026-01-02', corrected, 'Invalid scope', 'bed', bed.id),
    '22023',
  );
  await rejectsWith(
    save(firstId, 2, crypto.randomUUID(), '2026-01-02', corrected, 'Invalid scope', 'layout', bed.id),
    '22023',
  );
  await rejectsWith(
    save(firstId, 2, crypto.randomUUID(), '2026-01-02', corrected, 'Invalid scope', 'planting', bed.id),
    '22023',
  );
  assert.deepEqual(await record(firstId), before);
});

test('shared editors can correct history, while outsiders, revoked editors, anonymous access and direct writes are denied', async () => {
  await correctFirst();
  await db.as(editor);
  const edited = (await save(laterId, 1, crypto.randomUUID(), '2026-03-01', laterBefore.scene, 'Editor correction'))
    .rows[0];
  assert.equal(edited.last_request_actor, editor);
  assert.equal(edited.actor_id, owner);
  await rejectsWith(db.query("update public.garden_records set title='Direct' where id=$1", [firstId]), '42501');
  await rejectsWith(db.query('delete from public.garden_record_revisions'), '42501');
  await db.as(outsider);
  await rejectsWith(save(firstId, 2, crypto.randomUUID(), '2026-01-02', corrected), '42501');
  await db.as(owner);
  await db.query('select public.unshare_garden($1,$2)', [gardenId, editor]);
  await db.as(editor);
  await rejectsWith(save(firstId, 2, crypto.randomUUID(), '2026-01-02', corrected), '42501');
  await db.as(null, 'anon');
  await rejectsWith(save(firstId, 2, crypto.randomUUID(), '2026-01-02', corrected), '42501');
});

test('a bed record cannot create an overlapping garden on its date', async () => {
  await db.as(owner);
  const garden = await createGarden('Other garden');
  const draft = await saveDraft(garden, original);
  await recordDraft(draft, crypto.randomUUID(), '2026-01-01', 'Before');
  const moved = {
    ...original,
    beds: [
      { ...bed, xCm: 200 },
      { ...other, xCm: 0 },
    ],
  };
  const swapped = await saveDraft(garden, moved, draft);
  await rejectsWith(recordDraft(swapped, crypto.randomUUID(), '2026-02-01', 'Planting', bed.id), 'P0001');
  await rejectsWith(
    save(crypto.randomUUID(), null, crypto.randomUUID(), '2026-02-01', moved, 'Planting', 'bed', bed.id, garden),
    'P0001',
  );
  await rejectsWith(recordDraft(swapped, crypto.randomUUID(), '2026-02-01', 'Planting', 'missing-bed'), '22023');
  assert.equal((await one('select count(*) from public.garden_records where garden_id=$1', [garden])).count, 1);
  assert.equal((await recordDraft(swapped, crypto.randomUUID(), '2026-02-01', 'Swap')).scene.beds[0].xCm, 200);
});

test(
  'a bed record that overlaps the garden on its date has a code of its own',
  { todo: 'red: each error code means one thing (Stage 4)' },
  async () => {
    const draft = await saveDraft(gardenId, {
      ...original,
      beds: [
        { ...bed, xCm: 200 },
        { ...other, xCm: 0 },
      ],
    });
    await rejectsWith(recordDraft(draft, crypto.randomUUID(), '2026-02-15', 'Planting', bed.id), 'P4503');
  },
);

test('deletion checks the viewed revision and keeps a recovery copy without altering later records', async () => {
  await db.as(owner);
  const garden = await createGarden('Deletion garden');
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  const draft = await saveDraft(garden, original);
  const first = crypto.randomUUID(),
    later = crypto.randomUUID(),
    request = crypto.randomUUID();
  const firstRecord = await recordDraft(draft, first, '2026-01-01', 'First');
  const single = await saveDraft(garden, { ...original, beds: [bed] }, draft);
  const laterRecord = await recordDraft(single, later, '2026-03-01', 'Later');
  await rejectsWith(remove(first, 99, request, garden), '40001');
  await rejectsWith(remove(first, null, request, garden), '22023');
  const before = (await one('select to_jsonb(r) as body from public.garden_records r where id=$1', [first])).body;
  await remove(first, 1, request, garden);
  await remove(first, 1, request, garden);
  const deleted = await record(first);
  assert.ok(deleted.deleted_at);
  assert.equal(deleted.last_request_actor, owner);
  assert.equal(deleted.version, 2);
  await db.as();
  const audits = (await db.query('select * from public.garden_record_revisions where record_id=$1', [first])).rows;
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, 'deletion');
  assert.deepEqual(audits[0].previous_record, before);
  await db.as(owner);
  assert.deepEqual(await record(later), laterRecord);
  assert.equal(
    (await one('select count(*) from public.garden_records where garden_id=$1 and deleted_at is null', [garden])).count,
    1,
  );

  // Deleted records cannot be edited or brought back by a retry of the request that created them.
  await rejectsWith(
    one("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
      garden,
      draft.id,
      1,
      first,
      firstRecord.last_request_id,
      '2026-01-01',
      'First',
      '',
      null,
    ]),
    '40001',
  );
  await rejectsWith(
    save(first, 2, crypto.randomUUID(), '2026-01-01', original, 'First', 'layout', null, garden),
    'P0002',
  );

  // A new bed record builds on what is still recorded on its date: nothing, once the first record is deleted.
  const bedOnly = (
    await save(crypto.randomUUID(), null, crypto.randomUUID(), '2026-01-20', original, 'Bed', 'bed', bed.id, garden)
  ).rows[0];
  assert.deepEqual(bedOnly.scene, { ...original, beds: [bed] });
  assert.deepEqual(await record(later), laterRecord);

  await db.as(outsider);
  await rejectsWith(remove(later, 1, crypto.randomUUID(), garden), '42501');
  await db.as(editor);
  await remove(later, 1, crypto.randomUUID(), garden);
  assert.equal((await record(later)).last_request_actor, editor);
  await rejectsWith(db.query('update public.garden_records set deleted_at=null where id=$1', [later]), '42501');
  await db.as(owner);
  await db.query('select public.unshare_garden($1,$2)', [garden, editor]);
  await db.as(editor);
  await rejectsWith(remove(first, 1, request, garden), '42501');
  await db.as(null, 'anon');
  await rejectsWith(remove(first, 1, request, garden), '42501');
});

test('deleting a record that is gone or already deleted succeeds quietly', async () => {
  await remove(firstId, 1);
  await remove(firstId, 2);
  await remove(firstId, 1);
  await remove(crypto.randomUUID(), 1);
  assert.ok((await record(firstId)).deleted_at);
});

// Two days ahead, so it is after today in every time zone.
const future = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

test('a record is not dated after today in the time zone the browser sends', async () => {
  const correct = (date, zone) =>
    db.query('select * from public.save_garden_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
      gardenId,
      firstId,
      1,
      crypto.randomUUID(),
      date,
      zone,
      'Corrected entry',
      '',
      corrected,
      'layout',
      null,
    ]);
  await rejectsWith(correct(future, 'UTC'), 'P4522');
  await rejectsWith(correct('2026-01-02', null), '22023');
  assert.equal((await record(firstId)).version, 1);
});
