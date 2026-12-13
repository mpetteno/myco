import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanupModules, loadModule } from '../auth/helpers.mjs';
import { seedCatalogue } from '../catalogue/catalogue-fixture.mjs';
import { areaPlan, bed, rows, unplanted } from '../planting/area-fixtures.mjs';
import { actAs, createDatabase } from '../support/database.mjs';
import { chips, mulchPlan, straw } from './fixtures.mjs';

const model = await loadModule('tests/planting/area-modules.ts', 'mulch-plans-db');
const owner = '11111111-1111-4111-8111-111111111111';
const editor = '22222222-2222-4222-8222-222222222222';
const draftId = crypto.randomUUID();
let db, gardenId;
before(async () => {
  db = await createDatabase({ users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test' } });
  await seedCatalogue(db);
  await asUser(owner);
  gardenId = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Existing garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
});
after(async () => {
  await db.close();
  cleanupModules();
});
const asUser = (id) => actAs(db, id);
const rejected = (promise, code) => assert.rejects(promise, (error) => error.code === code);

// Mulch is stored on the areas of a bed's plan. Ground that is only covered is
// a prepared area with nothing planted.
const layers = (...materials) =>
  materials.map((material, index) => ({ id: `layer-${index}`, material: { ...material } }));
const covered = (values = {}) => unplanted({ prepared: true, mulch: layers(straw, chips), ...values });
// The fixtures build rows with plain crop fields; saved plans are always version 6.
const saved = (...areas) => model.patternDraft(areaPlan(...areas));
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
const stored = async () =>
  (await db.query('select document,version from public.garden_drafts where id=$1', [draftId])).rows[0];
const serverValid = async (beds) =>
  (await db.query('select private.valid_area_plans($1) as valid', [JSON.stringify(beds)])).rows[0].valid;

test('owners and shared editors save planting and ordered mulch layers together; a stale save changes nothing', async () => {
  await asUser(owner);
  const planted = { ...bed, areaPlan: saved(rows({ mulch: layers(straw, chips) })) };
  const first = await save([planted], null);
  assert.equal(first.version, 1);
  assert.deepEqual(first.document.beds, [planted]);
  await asUser(editor);
  const changed = { ...bed, areaPlan: saved(rows({ mulch: layers(straw, chips).reverse() })) };
  const result = await save([changed], 1);
  assert.equal(result.version, 2);
  assert.deepEqual(result.document.beds[0], changed);
  assert.deepEqual(
    result.document.beds[0].areaPlan.areas[0].mulch.map((layer) => layer.material.name),
    ['Wood chips', 'Straw'],
  );
  await rejected(save([bed], 1), '40001');
  assert.deepEqual((await stored()).document.beds[0], changed, 'a stale save cannot erase mulch or planting');
  const organic = (await db.query("select id from public.mulch_categories where code='organic'")).rows[0].id;
  await rejected(
    db.query("insert into public.mulch_types(name,category_id) values ('Not an admin',$1)", [organic]),
    '42501',
  );
});

test('database and client reject off-grid, cropped, overlapping, duplicate and malformed mulch areas and layers', async () => {
  await actAs(db);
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
  assert.equal(model.validateAreaPlan(saved(...strips.slice(1)), bed), null);
  assert.equal(await serverValid([{ ...bed, areaPlan: saved(...strips.slice(1)) }]), true);
  for (const areas of invalid) {
    const plan = saved(...areas);
    assert.ok(model.validateAreaPlan(plan, bed), JSON.stringify(areas));
    assert.equal(await serverValid([{ ...bed, areaPlan: plan }]), false, JSON.stringify(areas));
  }
  const narrow = { ...bed, widthCm: 95 };
  assert.ok(model.validateAreaPlan(saved(covered()), narrow));
  assert.equal(await serverValid([{ ...narrow, areaPlan: saved(covered()) }]), false);
  // Mulch saved beside the plan, as older versions of the app did, is not accepted.
  assert.equal(await serverValid([{ ...bed, mulchPlan: mulchPlan() }]), false);
  await asUser(owner);
  const before = await stored();
  for (const beds of [
    [{ ...bed, areaPlan: saved(covered({ xCm: 1 })) }],
    [{ ...narrow, areaPlan: saved(covered()) }],
    [{ ...bed, mulchPlan: mulchPlan() }],
  ])
    await rejected(save(beds, before.version), '22023');
  assert.deepEqual(await stored(), before);
});

test('client and database agree on adjacent areas with independent, repeatable material layers', async () => {
  await actAs(db);
  for (let index = 1; index <= 8; index++) {
    const first = covered({
      widthCm: 50,
      mulch: Array.from({ length: index }, (_, i) => ({ id: `first-${i}`, material: chips })),
    });
    const second = covered({ id: 'other', xCm: 50, widthCm: 50, mulch: [{ id: 'second', material: chips }] });
    const plan = saved(first, second);
    assert.equal(model.validateAreaPlan(plan, bed), null);
    assert.equal(await serverValid([{ ...bed, areaPlan: plan }]), true);
  }
});

test('mulch-only plans can be saved and cleared; revoked editors and anonymous users cannot reach the garden or its validation', async () => {
  await asUser(owner);
  const { version } = await stored();
  const mulched = await save([{ ...bed, areaPlan: saved(covered()) }], version);
  assert.equal(mulched.version, version + 1);
  assert.equal(mulched.document.beds[0].areaPlan.areas[0].mulch.length, 2);
  const cleared = await save([bed], version + 1);
  assert.equal(cleared.version, version + 2);
  assert.deepEqual(cleared.document.beds, [bed]);
  await db.query('select public.unshare_garden($1,$2)', [gardenId, editor]);
  await asUser(editor);
  await rejected(save([{ ...bed, areaPlan: saved(covered()) }], version + 2), '42501');
  assert.equal((await db.query('select id from public.gardens where id=$1', [gardenId])).rows.length, 0);
  assert.equal((await db.query('select id from public.garden_drafts where id=$1', [draftId])).rows.length, 0);
  // Validators are internal: the API roles reach them only through saves.
  await rejected(db.query('select private.valid_area_plans($1)', [JSON.stringify([bed])]), '42501');
  await actAs(db, null, 'anon');
  await rejected(db.query('select private.valid_area_plans($1)', [JSON.stringify([bed])]), '42501');
  await rejected(db.query('select * from public.garden_drafts'), '42501');
  await actAs(db);
  assert.deepEqual((await stored()).document.beds, [bed]);
});
