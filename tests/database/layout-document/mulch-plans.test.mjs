import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { areaPlan, bed, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { chips, mulchPlan, straw } from '../../support/fixtures/mulch.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/areas.ts', 'mulch-plans-db');
const owner = '11111111-1111-4111-8111-111111111111';
const editor = '22222222-2222-4222-8222-222222222222';
const draftId = crypto.randomUUID();
let db, gardenId;

// The owner's garden shared with the editor; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test' } });
  await seedCatalogue(db);
  await db.as(owner);
  const gardenId = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Existing garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
  return { db, gardenId };
});

beforeEach(async () => ({ db, gardenId } = await setup()));

afterEach(() => db.close());

after(cleanupModules);

// Mulch is stored on the areas of a bed's plan. Ground that is only covered is
// a prepared area with nothing planted.
const layers = (...materials) =>
  materials.map((material, index) => ({ id: `layer-${index}`, material: { ...material } }));

const covered = (values = {}) => unplanted({ prepared: true, mulch: layers(straw, chips), ...values });
const scene = (...beds) => ({ name: 'Existing garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds });

const save = async (beds, version) =>
  (
    await db.query('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      gardenId,
      draftId,
      version,
      crypto.randomUUID(),
      'Plan',
      scene(...beds),
    ])
  ).rows[0];

// The owner saves the draft with one bare bed, as version 1.
async function startDraft() {
  await db.as(owner);
  return save([bed], null);
}

const stored = async () =>
  (await db.query('select document,version from public.garden_drafts where id=$1', [draftId])).rows[0];

const serverValid = async (beds) =>
  (await db.query('select private.valid_area_plans($1) as valid', [JSON.stringify(beds)])).rows[0].valid;

test('owners and shared editors save planting and ordered mulch layers together; a stale save changes nothing', async () => {
  await db.as(owner);
  const planted = { ...bed, areaPlan: areaPlan(rows({ mulch: layers(straw, chips) })) };
  const first = await save([planted], null);
  assert.equal(first.version, 1);
  assert.deepEqual(first.document.beds, [planted]);
  await db.as(editor);
  const changed = { ...bed, areaPlan: areaPlan(rows({ mulch: layers(straw, chips).reverse() })) };
  const result = await save([changed], 1);
  assert.equal(result.version, 2);
  assert.deepEqual(result.document.beds[0], changed);
  assert.deepEqual(
    result.document.beds[0].areaPlan.areas[0].mulch.map((layer) => layer.material.name),
    ['Wood chips', 'Straw'],
  );
  await rejectsWith(save([bed], 1), '40001');
  assert.deepEqual((await stored()).document.beds[0], changed, 'a stale save cannot erase mulch or planting');
  const organic = (await db.query("select id from public.mulch_categories where code='organic'")).rows[0].id;
  await rejectsWith(
    db.query("insert into public.mulch_types(name,category_id) values ('Not an admin',$1)", [organic]),
    '42501',
  );
});

test('database and client reject off-grid, cropped, overlapping, duplicate and malformed mulch areas and layers', async () => {
  await db.as();
  const strips = Array.from({ length: 13 }, (_, index) =>
    covered({ id: `area-${index}`, yCm: index * 5, lengthCm: 5, mulch: [{ id: `layer-${index}`, material: chips }] }),
  );
  const invalid = [
    [covered({ xCm: 1 })],
    [covered({ widthCm: 105 })],
    [covered({ mulch: undefined })],
    [covered({ mulch: [null] })],
    [covered({ mulch: [{ id: ' ', material: chips }] })],
    [covered({ mulch: [{ id: 'a', material: { ...chips, version: 0 } }] })],
    [covered({ mulch: [{ id: 'a', material: { ...chips, name: ' ' } }] })],
    [covered({ mulch: [{ id: 'a', material: { ...chips, estimateMode: 'sheet' }, depthCm: 5 }] })],
    [covered(), covered({ id: 'other', mulch: [] })],
    [covered({ widthCm: 50 }), covered({ xCm: 50, widthCm: 50, mulch: [] })],
    [covered({ widthCm: 50 }), covered({ id: 'other', xCm: 50, widthCm: 50 })],
    strips,
    [covered({ mulch: Array.from({ length: 9 }, (_, index) => ({ id: `layer-${index}`, material: chips })) })],
  ];
  assert.equal(model.validateAreaPlan(areaPlan(...strips.slice(1)), bed), null);
  assert.equal(await serverValid([{ ...bed, areaPlan: areaPlan(...strips.slice(1)) }]), true);
  for (const areas of invalid) {
    const plan = areaPlan(...areas);
    assert.ok(model.validateAreaPlan(plan, bed), JSON.stringify(areas));
    assert.equal(await serverValid([{ ...bed, areaPlan: plan }]), false, JSON.stringify(areas));
  }
  const narrow = { ...bed, widthCm: 95 };
  assert.ok(model.validateAreaPlan(areaPlan(covered()), narrow));
  assert.equal(await serverValid([{ ...narrow, areaPlan: areaPlan(covered()) }]), false);
  // Mulch saved beside the plan, as older versions of the app did, is not accepted.
  assert.equal(await serverValid([{ ...bed, mulchPlan: mulchPlan() }]), false);
  await startDraft();
  const before = await stored();
  for (const beds of [
    [{ ...bed, areaPlan: areaPlan(covered({ xCm: 1 })) }],
    [{ ...narrow, areaPlan: areaPlan(covered()) }],
    [{ ...bed, mulchPlan: mulchPlan() }],
  ])
    await rejectsWith(save(beds, before.version), '22023');
  assert.deepEqual(await stored(), before);
});

test('client and database agree on adjacent areas with independent, repeatable material layers', async () => {
  await db.as();
  for (let index = 1; index <= 8; index++) {
    const first = covered({
      widthCm: 50,
      mulch: Array.from({ length: index }, (_, i) => ({ id: `first-${i}`, material: chips })),
    });
    const second = covered({ id: 'other', xCm: 50, widthCm: 50, mulch: [{ id: 'second', material: chips }] });
    const plan = areaPlan(first, second);
    assert.equal(model.validateAreaPlan(plan, bed), null);
    assert.equal(await serverValid([{ ...bed, areaPlan: plan }]), true);
  }
});

test('mulch-only plans can be saved and cleared; revoked editors and anonymous users cannot reach the garden or its validation', async () => {
  await startDraft();
  const { version } = await stored();
  const mulched = await save([{ ...bed, areaPlan: areaPlan(covered()) }], version);
  assert.equal(mulched.version, version + 1);
  assert.equal(mulched.document.beds[0].areaPlan.areas[0].mulch.length, 2);
  const cleared = await save([bed], version + 1);
  assert.equal(cleared.version, version + 2);
  assert.deepEqual(cleared.document.beds, [bed]);
  await db.query('select public.unshare_garden($1,$2)', [gardenId, editor]);
  await db.as(editor);
  await rejectsWith(save([{ ...bed, areaPlan: areaPlan(covered()) }], version + 2), '42501');
  assert.equal((await db.query('select id from public.gardens where id=$1', [gardenId])).rows.length, 0);
  assert.equal((await db.query('select id from public.garden_drafts where id=$1', [draftId])).rows.length, 0);
  // Validators are internal: the API roles reach them only through saves.
  await rejectsWith(db.query('select private.valid_area_plans($1)', [JSON.stringify([bed])]), '42501');
  await db.as(null, 'anon');
  await rejectsWith(db.query('select private.valid_area_plans($1)', [JSON.stringify([bed])]), '42501');
  await rejectsWith(db.query('select * from public.garden_drafts'), '42501');
  await db.as();
  assert.deepEqual((await stored()).document.beds, [bed]);
});
