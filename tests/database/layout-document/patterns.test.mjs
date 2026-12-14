import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { actAs, createDatabase } from '../../support/database.mjs';
import { plainPlan, plainRows, broadcast } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan, component, bed } from '../../support/fixtures/patterns.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/patterns.ts', 'pattern-db');

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';

const draftId = crypto.randomUUID();
let db, garden;
const asUser = (id) => actAs(db, id);
const scene = (beds) => ({ name: 'Pattern test', dimensions: { widthCm: 500, lengthCm: 500 }, beds });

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

// The validators are internal, so these checks run as the superuser.
const serverValid = async (document) =>
  (await db.query('select private.valid_area_plans($1) as valid', [JSON.stringify([document])])).rows[0].valid;

const candidates = async (area) =>
  Number((await db.query('select private.pattern_row_candidates($1) as count', [JSON.stringify(area)])).rows[0].count);

before(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'other@example.test' },
  });
  await seedCatalogue(db);
  await asUser(owner);
  garden = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Pattern test', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  await actAs(db);
});

after(async () => {
  await db.close();
  cleanupModules();
});

test('client and database agree on capacity across patterns, directions, row counts, grid sizes and clearances', async () => {
  for (const kind of ['single', 'alternating', 'in-row'])
    for (const rowDirection of ['width', 'length'])
      for (const rowCount of [null, 1, 2, 3, 8])
        for (const widthCm of [25, 65, 100, 155])
          for (const lengthCm of [30, 105, 200]) {
            const area = patternArea(kind, {
              rowDirection,
              rowCount,
              widthCm,
              lengthCm,
              clearancesCm: { left: 20, bottom: 25 },
            });
            const document = { ...bed, widthCm, lengthCm, areaPlan: patternPlan(area) },
              preview = model.previewAreaPlan(document.areaPlan, document);
            assert.equal(
              await serverValid(document),
              preview.error === null,
              JSON.stringify({ kind, rowDirection, rowCount, widthCm, lengthCm, error: preview.error }),
            );
            if (!preview.error) {
              assert.equal(await candidates(area), preview.points.length);
            }
          }
});

test('a crop repeated within one pattern is accepted', async () => {
  const a = component('a'),
    duplicate = { ...structuredClone(a), id: 'second-a' };
  const area = patternArea('alternating', {
    widthCm: 200,
    rowCount: 5,
    pattern: { kind: 'alternating', entries: [a, duplicate, component('b')] },
  });
  assert.equal(await serverValid({ ...bed, widthCm: 200, areaPlan: patternPlan(area) }), true);
});

test('malformed patterns, snapshots, clearances and cumulative candidate excess are rejected', async () => {
  const mutations = [
    (a) => (a.pattern = null),
    (a) => (a.pattern.kind = 'unknown'),
    (a) => (a.pattern.kind = ['alternating']),
    (a) => (a.pattern.entries = {}),
    (a) => (a.pattern.entries = []),
    (a) => (a.pattern.entries[0] = null),
    (a) => (a.pattern.entries[1].id = 'a'),
    (a) => delete a.pattern.entries[1].id,
    (a) => (a.pattern.entries[0].id = ' ' + 'a'.repeat(128) + ' '),
    (a) => (a.pattern.entries[1].plant.id = 'crop-a'),
    (a) => (a.pattern.entries[0].plant.typeVersion = 0),
    (a) => (a.pattern.entries[0].plant.cultivarId = 'missing-fields'),
    (a) => (a.pattern.entries[0].plantSpacingCm = '20'),
    (a) => (a.pattern.entries[0].plantSpacingCm = 0),
    (a) => (a.pattern.entries[0].extra = 1),
    (a) => (a.rowCount = 1),
    (a) => (a.rowCount = 1.5),
    (a) => delete a.rowCount,
    (a) => (a.rowSpacingCm = null),
    (a) => (a.clearancesCm = null),
    (a) => (a.clearancesCm = { left: 10 }),
    (a) => (a.clearancesCm = { left: 16 }),
    (a) => (a.clearancesCm = { unknown: 20 }),
    (a) => (a.plant = {}),
    (a) => (a.plantSpacingCm = 20),
    (a) => (a.purpose = 'green_manure'),
    (a) => (a.mulch = null),
  ];
  for (const change of mutations) {
    const area = patternArea();
    change(area);
    const document = { ...bed, areaPlan: patternPlan(area) };
    assert.ok(model.validateAreaPlan(document.areaPlan, bed), JSON.stringify(area));
    assert.equal(await serverValid(document), false, JSON.stringify(area));
  }
  // The retired `sections` pattern, in the shape it used to be saved in.
  const retired = patternArea();
  retired.pattern = {
    kind: 'sections',
    entries: retired.pattern.entries.map((entry) => ({ ...entry, lengthWeight: 1 })),
  };
  assert.ok(model.validateAreaPlan(patternPlan(retired), bed));
  assert.equal(await serverValid({ ...bed, areaPlan: patternPlan(retired) }), false);
  const area = patternArea('alternating', { widthCm: 1000, lengthCm: 1000, rowSpacingCm: 5, rowCount: null });
  area.pattern.entries.forEach((e) => (e.plantSpacingCm = 5));
  assert.equal(await serverValid({ ...bed, widthCm: 1000, lengthCm: 1000, areaPlan: patternPlan(area) }), false);
  const first = patternArea('alternating', { widthCm: 500, lengthCm: 1000, rowSpacingCm: 5, rowCount: null });
  first.pattern.entries.forEach((e) => (e.plantSpacingCm = 5));
  const second = { ...structuredClone(first), id: 'second', xCm: 500 };
  assert.equal(await serverValid({ ...bed, widthCm: 1000, lengthCm: 1000, areaPlan: patternPlan(first) }), true);
  assert.equal(
    await serverValid({ ...bed, widthCm: 1000, lengthCm: 1000, areaPlan: patternPlan(first, second) }),
    false,
  );
});

test('pattern rows sit beside broadcast areas; legacy fields and overlapping bounds are rejected', async () => {
  const document = {
    ...bed,
    widthCm: 200,
    areaPlan: patternPlan(patternArea('alternating'), broadcast({ id: 'seed', xCm: 100, widthCm: 100 })),
  };
  assert.equal(model.validateAreaPlan(document.areaPlan, document), null);
  assert.equal(await serverValid(document), true);
  assert.equal(await serverValid({ ...document, plantingPlan: {} }), false);
  // Plans saved before patterns existed describe a row with plain crop fields.
  assert.equal(await serverValid({ ...bed, areaPlan: plainPlan(plainRows()) }), false);
  assert.equal(await serverValid({ ...bed, areaPlan: { ...plainPlan(plainRows()), version: 6 } }), false);
  assert.equal(await serverValid({ ...bed, areaPlan: { ...patternPlan(patternArea('single')), version: 5 } }), false);
  assert.equal(await serverValid({ ...bed, areaPlan: patternPlan(patternArea('single')) }), true);
  const overlap = structuredClone(document);
  overlap.areaPlan.areas[1].xCm = 95;
  assert.equal(await serverValid(overlap), false);
  const extra = structuredClone(document);
  extra.areaPlan.areas[1].pattern = { kind: 'single' };
  assert.equal(await serverValid(extra), false);
});

test('fractional chosen spacing, cultivar identity, missing references and the exact candidate limit agree', async () => {
  for (const kind of ['single', 'alternating', 'in-row'])
    for (const plantSpacingCm of [0.1, 7.5, 25, 31.1])
      for (const rowSpacingCm of [5.1, 33.3, 50]) {
        const area = patternArea(kind, { rowCount: null, rowSpacingCm, clearancesCm: { right: 25, top: 20 } });
        if (kind === 'single') area.pattern.plantSpacingCm = plantSpacingCm;
        else for (const entry of area.pattern.entries) entry.plantSpacingCm = plantSpacingCm;
        const document = { ...bed, areaPlan: patternPlan(area) },
          result = model.previewAreaPlan(document.areaPlan, bed);
        assert.equal(await serverValid(document), !result.error);
        if (!result.error) {
          assert.equal(await candidates(area), result.points.length);
          const keys = result.points.map((p) => `${p.xCm},${p.yCm}`);
          assert.equal(new Set(keys).size, keys.length);
        }
      }
  const area = patternArea();
  area.pattern.entries[1].plant = {
    ...area.pattern.entries[0].plant,
    cultivarId: 'cultivar-b',
    cultivarName: 'Cultivar B',
    cultivarVersion: 1,
    plantSpacingCm: null,
    rowSpacingCm: null,
  };
  assert.equal(await serverValid({ ...bed, areaPlan: patternPlan(area) }), true);
  assert.equal(model.validateAreaPlan(patternPlan(area), bed), null);
  for (const lengthCm of [50025, 50030]) {
    const large = patternArea('alternating', { lengthCm });
    large.pattern.entries.forEach((e) => (e.plantSpacingCm = 5));
    const document = { ...bed, lengthCm, areaPlan: patternPlan(large) };
    assert.equal(await serverValid(document), lengthCm === 50025);
    assert.equal(!model.validateAreaPlan(document.areaPlan, document), lengthCm === 50025);
  }
});

test('owners and editors save and record pattern plans; invalid, stale, outsider and anonymous writes fail', async () => {
  const rejected = (promise, code) => assert.rejects(promise, (e) => e.code === code);
  await asUser(owner);
  const beds = [{ ...bed, areaPlan: patternPlan(patternArea('in-row')) }];
  const first = await save(beds, null);
  assert.equal(first.version, 1);
  assert.deepEqual(first.document.beds, beds);
  const invalid = structuredClone(beds);
  invalid[0].areaPlan.areas[0].pattern.entries[0].plantSpacingCm = 0;
  await rejected(save(invalid, 1), '22023');
  await rejected(save([{ ...bed, areaPlan: plainPlan(plainRows()) }], 1), '22023');
  assert.equal((await db.query('select version from public.garden_drafts where id=$1', [draftId])).rows[0].version, 1);
  await asUser(editor);
  const changed = structuredClone(beds);
  changed[0].areaPlan.areas[0].rowCount = 3;
  const second = await save(changed, 1);
  assert.equal(second.version, 2);
  assert.deepEqual(second.document.beds, changed);
  await rejected(save(beds, 1), '40001');
  const record = (
    await db.query('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
      garden,
      draftId,
      2,
      crypto.randomUUID(),
      crypto.randomUUID(),
      '2026-11-24',
      'Mixed planting',
      '',
      null,
    ])
  ).rows[0];
  assert.deepEqual(record.scene.beds, changed);
  const historical = structuredClone(record.scene);
  historical.beds[0].areaPlan.areas[0].rowCount = 2;
  const correct = (document, version, request = crypto.randomUUID()) =>
    db.query('select * from public.save_garden_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
      garden,
      record.id,
      version,
      request,
      '2026-11-24',
      'Corrected mixed planting',
      '',
      document,
      record.kind,
      record.bed_id,
    ]);
  const request = crypto.randomUUID(),
    corrected = (await correct(historical, record.version, request)).rows[0];
  assert.deepEqual(corrected.scene, historical);
  assert.equal(corrected.version, record.version + 1);
  assert.deepEqual(
    (await correct(historical, record.version, request)).rows[0],
    corrected,
    'record retries do not duplicate revisions',
  );
  assert.equal(
    (
      await db.query('select count(*)::int as count from public.garden_record_revisions where record_id=$1', [
        record.id,
      ])
    ).rows[0].count,
    1,
  );
  const badRecord = structuredClone(historical);
  badRecord.beds[0].areaPlan.areas[0].pattern.entries[0].plantSpacingCm = 0;
  await rejected(correct(badRecord, corrected.version), '22023');
  assert.deepEqual(
    (await db.query('select document from public.garden_drafts where id=$1', [draftId])).rows[0].document.beds,
    changed,
    'correcting a record does not replace the draft',
  );
  await asUser(outsider);
  await rejected(save(beds, 2), '42501');
  assert.equal((await db.query('select id from public.garden_drafts where id=$1', [draftId])).rows.length, 0);
  await rejected(db.query('select private.pattern_row_candidates($1)', [JSON.stringify(patternArea())]), '42501');
  await actAs(db, null, 'anon');
  await rejected(save(beds, 2), '42501');
  await rejected(db.query('select private.pattern_row_candidates($1)', [JSON.stringify(patternArea())]), '42501');
  await asUser(owner);
  assert.equal((await save([], 2)).version, 3, 'deleting a bed remains possible');
  await actAs(db);
});

test('within-row sequence schemas, chosen gaps, partial cycles and candidate counts agree with PostgreSQL', async () => {
  for (const sequence of model.IN_ROW_SEQUENCES)
    for (const rowCount of [null, 1, 3])
      for (const plantSpacingCm of [5.1, 25, 31.1, 100])
        for (const lengthCm of [60, 155, 230]) {
          const area = patternArea('in-row', { widthCm: 155, lengthCm, rowCount });
          area.pattern.sequence = sequence;
          area.pattern.entries.push(component('c'));
          area.pattern.entries[0].plantSpacingCm = plantSpacingCm;
          const document = { ...bed, widthCm: 155, lengthCm, areaPlan: patternPlan(area) },
            preview = model.previewAreaPlan(document.areaPlan, document);
          assert.equal(
            await serverValid(document),
            !preview.error,
            JSON.stringify({ sequence, rowCount, plantSpacingCm, lengthCm, error: preview.error }),
          );
          if (!preview.error) assert.equal(await candidates(area), preview.points.length);
        }
  for (const mutation of [
    (a) => delete a.pattern.sequence,
    (a) => (a.pattern.sequence = 'unknown'),
    (a) => (a.pattern.sequence = ['repeat']),
    (a) => (a.pattern.extra = true),
    (a) => (a.pattern.entries[0].extra = 1),
  ]) {
    const area = patternArea('in-row');
    mutation(area);
    assert.equal(await serverValid({ ...bed, areaPlan: patternPlan(area) }), false);
  }
});
