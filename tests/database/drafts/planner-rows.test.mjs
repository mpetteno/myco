import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';

const bed = { id: 'a', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };
const doc = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed] };
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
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

const saveDraft = (id, version = null, gardenId = garden) =>
  row('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
    gardenId,
    id,
    version,
    crypto.randomUUID(),
    'Alternative',
    doc,
  ]);

// Saves the planner's rows of a draft: `version` is the list's, `draft` the draft's version.
const save = (draft, activities, options = {}) =>
  row('select * from public.save_garden_draft_activities($1,$2,$3,$4,$5,$6)', [
    options.garden ?? garden,
    draft.id,
    'draftVersion' in options ? options.draftVersion : draft.version,
    options.version ?? null,
    'request' in options ? options.request : crypto.randomUUID(),
    JSON.stringify(activities),
  ]);

const stored = (draft) =>
  row('select activities, version from public.garden_draft_activities where draft_id=$1', [draft.id]);

const record = (draft, bedId = null) =>
  row("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
    garden,
    draft.id,
    draft.version,
    crypto.randomUUID(),
    crypto.randomUUID(),
    '2026-11-24',
    'Done',
    '',
    bedId,
  ]);

// A row as the planner keeps it: the date and title may still be empty.
const care = (id = 'row-1', values = {}) => ({
  id,
  activityType: 'care',
  bedId: 'a',
  plannedDate: '',
  title: '',
  notes: '',
  ...values,
});

const transplant = (values = {}) => ({
  ...care('transplant-1'),
  activityType: 'transplant',
  areaId: 'area-a',
  transplantCropKey: 'crop-a',
  transplantBatch: { cropKey: 'crop-a', source: 'seedbed', positions: ['0:0:0', '0:0:1'], seedbedCount: 2 },
  ...values,
});

const sowingLine = {
  crop: { ...snapshot },
  planned: 6,
  buffer: 0,
  sources: [{ bedId: 'a', bedName: 'Herbs', areaId: 'area-a', areaNumber: 1, count: 6 }],
};

const sowing = (values = {}) => ({
  ...care('sowing-1'),
  activityType: 'seedbed_sowing',
  bedId: '',
  sowingBatchId: '44444444-4444-4444-8444-444444444444',
  sowingLines: [sowingLine],
  ...values,
});

const list = [
  care('row-1'),
  care('row-2', {
    activityType: 'layout',
    areaId: 'area-a',
    plannedDate: '2026-11-30',
    title: 'Build the bed',
    notes: 'Before the rain',
    workRecap: 'Dig, then rake',
    workItems: [{ id: 'one', text: 'Dig', done: false }],
    removedWork: ['prepare-bed:a'],
    activityKey: '["layout","a","area-a"]',
  }),
  transplant(),
  sowing(),
  care('manure-1', {
    activityType: 'planting',
    greenManureDraft: { profile: 'autumn', cutDate: '', cutDetails: { title: 'Cut', notes: '' } },
  }),
  care('feeding-1', {
    amendments: {
      choices: { 'area-a': 'mix' },
      lines: [{ id: 'one', kind: 'compost', name: 'Compost', grams: 500, areaIds: ['area-a'] }],
    },
  }),
  care('cut-1', {
    activityType: 'mulch',
    greenManureCut: { profile: 'spring', sowingId: 'manure-1', nextCropDate: '2027-04-01' },
  }),
];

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

test('a draft keeps one list of planner rows, saved whole at the version loaded and shared with members', async () => {
  const draft = await saveDraft(crypto.randomUUID());
  const request = crypto.randomUUID();
  const first = await save(draft, list, { request });
  assert.equal(first.version, 1);
  assert.deepEqual(first.activities, list);
  // A retry after a lost answer gets the same list back; the same id with other rows is a bug.
  assert.equal((await save(draft, list, { request })).version, 1);
  await rejectsWith(save(draft, [care()], { request, version: 1 }), '22023');

  await user(editor);
  assert.deepEqual((await stored(draft)).activities, list);
  await rejectsWith(save(draft, list, { request }), '22023');
  const second = await save(draft, [care()], { version: 1 });
  assert.equal(second.version, 2);
  // A list someone else changed, or one created since the caller loaded none, is stale.
  await rejectsWith(save(draft, list, { version: 1 }), '40001');
  await rejectsWith(save(draft, list), '40001');
  // An empty list is kept as one.
  assert.deepEqual((await save(draft, [], { version: 2 })).activities, []);

  await user(outsider);
  assert.equal(await stored(draft), undefined);
  await rejectsWith(save(draft, list, { version: 3 }), '42501');
  await user(owner);
  await rejectsWith(
    db.query(
      "insert into public.garden_draft_activities(draft_id,garden_id,activities,last_request_id,last_request_hash) values($1,$2,'[]',$3,'x')",
      [draft.id, garden, crypto.randomUUID()],
    ),
    '42501',
  );
});

test("planner rows are checked with the schedule's types and limits", async () => {
  const draft = await saveDraft(crypto.randomUUID());
  const positions = (count) => Array.from({ length: count }, (_, index) => `${index}:0:0`);
  const refused = [
    care('row-1', { activityType: 'seedbed_loss' }),
    care('row-1', { activityType: 'watering' }),
    care('row-1', { id: '' }),
    care('row-1', { bedId: 7 }),
    care('row-1', { areaId: 'x'.repeat(129) }),
    care('row-1', { plannedDate: '2026-02-30' }),
    care('row-1', { plannedDate: 'tomorrow' }),
    care('row-1', { plannedDate: '0000-01-01' }),
    care('row-1', { title: 'x'.repeat(121) }),
    care('row-1', { notes: 'x'.repeat(2001) }),
    care('row-1', { workRecap: 'x'.repeat(4001) }),
    care('row-1', { workItems: [{ id: 'one', text: ' ', done: false }] }),
    care('row-1', { removedWork: 'prepare-bed:a' }),
    care('row-1', { removedWork: [''] }),
    care('row-1', { removedWork: [7] }),
    care('row-1', { activityKey: '' }),
    care('row-1', { colour: 'red' }),
    care('row-1', { transplantCropKey: 'crop-a' }),
    transplant({ transplantBatch: { ...transplant().transplantBatch, positions: ['1000000:0:0'], seedbedCount: 0 } }),
    transplant({ transplantBatch: { ...transplant().transplantBatch, positions: ['0:0:0', '0:0:0'] } }),
    transplant({ transplantBatch: { ...transplant().transplantBatch, positions: ['first'] } }),
    transplant({ transplantBatch: { ...transplant().transplantBatch, seedbedCount: 3 } }),
    transplant({ transplantBatch: { ...transplant().transplantBatch, source: 'shop' } }),
    sowing({ sowingLines: undefined }),
    sowing({ sowingLines: [sowingLine, sowingLine] }),
    sowing({ sowingLines: [{ ...sowingLine, planned: 0 }] }),
    sowing({ sowingLines: [{ ...sowingLine, crop: { id: 'crop' } }] }),
    sowing({ activityType: 'care' }),
    care('row-1', { greenManureDraft: { profile: 'summer', cutDate: '' } }),
    care('row-1', { activityType: 'harvest', amendments: {} }),
    care('row-1', { amendments: [] }),
    care('row-1', { amendments: { choices: { 'area-a': 1 } } }),
    care('row-1', { amendments: { lines: [{ id: 'one' }] } }),
    care('row-1', {
      greenManureDraft: { profile: 'autumn', cutDate: '', cutDetails: { title: 'x'.repeat(121), notes: '' } },
    }),
    care('row-1', { greenManureCut: { profile: 'spring' } }),
  ];
  for (const activity of refused) await rejectsWith(save(draft, [activity]), '23514');
  await rejectsWith(save(draft, [care('row-1'), care('row-1')]), '23514');
  await rejectsWith(save(draft, [care('row-1', { activityKey: 'x'.repeat(5_000_001) })]), '23514');
  await rejectsWith(save(draft, { rows: [] }), '22023');

  // At most 500 rows, with the longest fields the schedule takes and a transplant of many positions.
  const most = Array.from({ length: 500 }, (_, index) =>
    care(`row-${index}`, { title: 'x'.repeat(120), notes: 'x'.repeat(2000), workRecap: 'x'.repeat(4000) }),
  );
  await rejectsWith(save(draft, [...most, care('row-500')]), '23514');
  assert.equal((await save(draft, most)).version, 1);
  const full = transplant({ transplantBatch: { ...transplant().transplantBatch, positions: positions(100000) } });
  assert.equal((await save(draft, [full], { version: 1 })).version, 2);
});

test('rows are saved only for the current, open and unrecorded version of a draft', async () => {
  const draft = await saveDraft(crypto.randomUUID());
  await rejectsWith(save({ id: crypto.randomUUID(), version: 1 }, list), 'P0002');
  await user(outsider);
  const elsewhere = await saveDraft(crypto.randomUUID(), null, other);
  await user(owner);
  await rejectsWith(save(elsewhere, list), 'P0002');
  await rejectsWith(save(draft, list, { draftVersion: 2 }), '40001');
  await rejectsWith(save(draft, list, { draftVersion: null }), '22023');
  await rejectsWith(save(draft, list, { request: null }), '22023');

  await db.as(null);
  await db.query('update public.garden_drafts set closed_at=now() where id=$1', [draft.id]);
  await user(owner);
  await rejectsWith(save(draft, list), 'P4524');
  await db.as(null);
  await db.query('update public.garden_drafts set closed_at=null where id=$1', [draft.id]);
  await user(owner);

  const saved = await save(draft, list);
  // A bed recorded alone leaves the plan as it is; recording the whole draft settles it.
  await record(draft, 'a');
  assert.deepEqual((await stored(draft)).activities, list);
  await record(draft);
  assert.deepEqual(await stored(draft), { activities: [], version: 2 });
  await rejectsWith(save(draft, list, { version: 2 }), 'P4514');
  // A later version of the draft is planned afresh.
  const next = await saveDraft(draft.id, draft.version);
  assert.equal((await save(next, list, { version: 2 })).version, 3);
  assert.equal(saved.version, 1);

  // Deleting the draft deletes its rows.
  await db.query('select public.delete_garden_draft($1,$2,$3)', [garden, next.id, next.version]);
  await db.as(null);
  assert.equal(await stored(draft), undefined);
});

test('a late retry of the last save, after the whole draft was recorded, is refused as recorded', async () => {
  const draft = await saveDraft(crypto.randomUUID());
  const request = crypto.randomUUID();
  await save(draft, list, { request });
  await record(draft);
  await rejectsWith(save(draft, list, { request, version: null }), 'P4514');
  assert.deepEqual(await stored(draft), { activities: [], version: 2 });
});
