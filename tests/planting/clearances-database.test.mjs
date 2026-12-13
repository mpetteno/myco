import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { loadModule, cleanupModules } from '../auth/helpers.mjs';
import { seedCatalogue } from '../catalogue/catalogue-fixture.mjs';
import { actAs, createDatabase } from '../support/database.mjs';
import { rows, broadcast, areaPlan, bed } from './area-fixtures.mjs';
import { planV5, areaV2 } from './fixtures.mjs';
const model = await loadModule('tests/planting/area-modules.ts', 'clearances-db');
const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';
const draftId = crypto.randomUUID();
let db, garden;
const asUser = (id) => actAs(db, id);
// The fixtures build rows with plain crop fields; saved plans are always version 6.
const saved = (...areas) => model.patternDraft(areaPlan(...areas));
before(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'other@example.test' },
  });
  await seedCatalogue(db);
  await asUser(owner);
  garden = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Clearance test', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  await actAs(db);
});
after(async () => {
  await db.close();
  cleanupModules();
});
// The validators are internal, so these checks run as the superuser.
const serverValid = async (document) =>
  (await db.query('select private.valid_area_plans($1) as valid', [JSON.stringify([document])])).rows[0].valid;

test('client and database agree on asymmetric minima, capacity and row directions', async () => {
  let accepted = 0;
  for (const rowDirection of ['width', 'length'])
    for (const rowCount of [null, 1, 2, 4])
      for (const widthCm of [30, 65, 100, 200])
        for (const lengthCm of [30, 90, 200]) {
          const area = rows({
            widthCm,
            lengthCm,
            rowDirection,
            rowCount,
            clearancesCm: { top: 30, left: 50, bottom: 20 },
          });
          const document = { ...bed, widthCm, lengthCm, areaPlan: saved(area) };
          const valid = !model.validateAreaPlan(document.areaPlan, document);
          assert.equal(
            await serverValid(document),
            valid,
            JSON.stringify({ rowDirection, rowCount, widthCm, lengthCm }),
          );
          accepted += valid;
        }
  assert.ok(accepted > 20 && accepted < 96, 'the cases cover both outcomes');
  const size = { widthCm: 10000, lengthCm: 10000 };
  const tight = rows({
    ...size,
    rowCount: null,
    plantSpacingCm: 5,
    rowSpacingCm: 5,
    clearancesCm: { top: 4950, right: 4950, bottom: 4950, left: 4950 },
  });
  const document = { ...bed, ...size, areaPlan: saved(tight) };
  assert.equal(model.validateAreaPlan(document.areaPlan, document), null);
  assert.equal(await serverValid(document), true);
});

test('database rejects malformed overrides, crop-minimum violations, unsupported area kinds and legacy formats', async () => {
  for (const clearancesCm of [
    null,
    [],
    '20',
    { left: null },
    { left: '20' },
    { top: 10 },
    { right: -5 },
    { bottom: 17.5 },
    { left: 16 },
    // oxlint-disable-next-line no-loss-of-precision -- deliberately past the largest safe integer
    { left: 9007199254740995 },
    { unexpected: 20 },
  ]) {
    const area = rows({ clearancesCm });
    const document = { ...bed, areaPlan: saved(area) };
    assert.ok(model.validateAreaPlan(document.areaPlan, document));
    assert.equal(await serverValid(document), false, JSON.stringify(clearancesCm));
  }
  for (const document of [
    { ...bed, areaPlan: saved(broadcast({ clearancesCm: { top: 20 } })) },
    { ...bed, areaPlan: areaPlan(rows({ clearancesCm: {} })) },
    { ...bed, areaPlan: { ...saved(rows({ clearancesCm: {} })), version: 4 } },
    { ...bed, plantingPlan: planV5({ version: 3, areas: [areaV2({ clearancesCm: {} })] }) },
    {
      ...bed,
      widthCm: 200,
      areaPlan: saved(
        rows({ widthCm: 60, rowCount: null, clearancesCm: { left: 50 } }),
        rows({ id: 'other', xCm: 60, widthCm: 140 }),
      ),
    },
  ])
    assert.equal(await serverValid(document), false);
  assert.equal(await serverValid({ ...bed, areaPlan: saved(rows({ clearancesCm: {} })) }), true);
});

test('owners and shared editors round-trip clearances; invalid saves change nothing and unrelated users cannot change the garden', async () => {
  const rejected = (promise, code) => assert.rejects(promise, (e) => e.code === code);
  const scene = (beds) => ({ name: 'Clearance test', dimensions: { widthCm: 500, lengthCm: 500 }, beds });
  const save = async (beds, version) =>
    (
      await db.query('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
        garden,
        draftId,
        version,
        crypto.randomUUID(),
        'Plan',
        scene(beds),
      ])
    ).rows[0];
  const stored = async () =>
    (await db.query('select document,version from public.garden_drafts where id=$1', [draftId])).rows[0];
  await asUser(owner);
  const document = [{ ...bed, areaPlan: saved(rows({ clearancesCm: { left: 50, top: 30 } })) }];
  const first = await save(document, null);
  assert.equal(first.version, 1);
  assert.deepEqual(first.document.beds, document);
  const invalid = structuredClone(document);
  invalid[0].areaPlan.areas[0].clearancesCm.left = 10;
  await rejected(save(invalid, 1), '22023');
  assert.equal((await stored()).version, 1);
  await asUser(editor);
  const next = structuredClone(document);
  next[0].areaPlan.areas[0].clearancesCm.left = 45;
  assert.deepEqual((await save(next, 1)).document.beds, next);
  await rejected(save(document, 1), '40001');
  await asUser(outsider);
  await rejected(save(document, 2), '42501');
  await asUser(owner);
  assert.deepEqual((await stored()).document.beds, next);
  const recorded = (
    await db.query('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
      garden,
      draftId,
      2,
      crypto.randomUUID(),
      crypto.randomUUID(),
      '2026-11-24',
      'With minimum clearances',
      '',
      null,
    ])
  ).rows[0];
  assert.deepEqual(recorded.scene.beds, next);
  await actAs(db);
});
