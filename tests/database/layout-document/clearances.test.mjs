import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { rows, broadcast, areaPlan, plainPlan, plainRows, bed } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/areas.ts', 'clearances-db');

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';

const draftId = crypto.randomUUID();
let db, garden;

before(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'other@example.test' },
  });
  await seedCatalogue(db);
  await db.as(owner);
  garden = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Clearance test', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  await db.as();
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
          const document = { ...bed, widthCm, lengthCm, areaPlan: areaPlan(area) };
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
  const document = { ...bed, ...size, areaPlan: areaPlan(tight) };
  assert.equal(model.validateAreaPlan(document.areaPlan, document), null);
  assert.equal(await serverValid(document), true);
});

test('database rejects malformed overrides, negative distances, unsupported area kinds and legacy formats', async () => {
  for (const clearancesCm of [
    null,
    [],
    '20',
    { left: null },
    { left: '20' },
    { right: -5 },
    { bottom: 17.5 },
    { left: 16 },
    // oxlint-disable-next-line no-loss-of-precision -- deliberately past the largest safe integer
    { left: 9007199254740995 },
    { unexpected: 20 },
  ]) {
    const area = rows({ clearancesCm });
    const document = { ...bed, areaPlan: areaPlan(area) };
    assert.ok(model.validateAreaPlan(document.areaPlan, document));
    assert.equal(await serverValid(document), false, JSON.stringify(clearancesCm));
  }
  for (const document of [
    { ...bed, areaPlan: areaPlan(broadcast({ clearancesCm: { top: 20 } })) },
    { ...bed, areaPlan: plainPlan(plainRows({ clearancesCm: {} })) },
    { ...bed, areaPlan: { ...areaPlan(rows({ clearancesCm: {} })), version: 4 } },
    {
      ...bed,
      widthCm: 200,
      areaPlan: areaPlan(
        rows({ widthCm: 60, rowCount: null, clearancesCm: { left: 50 } }),
        rows({ id: 'other', xCm: 60, widthCm: 140 }),
      ),
    },
  ])
    assert.equal(await serverValid(document), false);
  assert.equal(await serverValid({ ...bed, areaPlan: areaPlan(rows({ clearancesCm: {} })) }), true);
});

test('client and database take clearances below the border distance of the crop, down to the edge itself', async () => {
  for (const cm of [0, 5, 10]) {
    const document = {
      ...bed,
      areaPlan: areaPlan(rows({ clearancesCm: { top: cm, right: cm, bottom: cm, left: cm } })),
    };
    assert.equal(model.validateAreaPlan(document.areaPlan, document), null, `${cm} cm`);
    assert.equal(await serverValid(document), true, `${cm} cm`);
  }
});

test('owners and shared editors round-trip clearances; invalid saves change nothing and unrelated users cannot change the garden', async () => {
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
  await db.as(owner);
  const document = [{ ...bed, areaPlan: areaPlan(rows({ clearancesCm: { left: 50, top: 30 } })) }];
  const first = await save(document, null);
  assert.equal(first.version, 1);
  assert.deepEqual(first.document.beds, document);
  const invalid = structuredClone(document);
  invalid[0].areaPlan.areas[0].clearancesCm.left = 7;
  await rejectsWith(save(invalid, 1), '23514');
  assert.equal((await stored()).version, 1);
  await db.as(editor);
  const next = structuredClone(document);
  next[0].areaPlan.areas[0].clearancesCm.left = 45;
  assert.deepEqual((await save(next, 1)).document.beds, next);
  await rejectsWith(save(document, 1), '40001');
  await db.as(outsider);
  await rejectsWith(save(document, 2), '42501');
  await db.as(owner);
  assert.deepEqual((await stored()).document.beds, next);
  const recorded = (
    await db.query("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
      garden,
      draftId,
      2,
      crypto.randomUUID(),
      crypto.randomUUID(),
      '2026-11-24',
      'With chosen clearances',
      '',
      null,
    ])
  ).rows[0];
  assert.deepEqual(recorded.scene.beds, next);
  await db.as();
});
