import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, planV5, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/patterns.ts', 'planting-db');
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
      [owner, 'Fixture garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  await db.query('select public.share_garden($1,$2)', [gardenId, 'editor@example.test']);
  return { db, gardenId };
});

beforeEach(async () => ({ db, gardenId } = await setup()));

afterEach(() => db.close());

after(cleanupModules);

// One crop in rows: the plan a bed gets when a gardener picks a crop for an area.
const area = ({ plant, plantSpacingCm = 30, ...values } = {}) =>
  patternArea('single', {
    pattern: { kind: 'single', plant: plant === undefined ? { ...snapshot } : plant, plantSpacingCm },
    ...values,
  });

const cropPlan = (...areas) => patternPlan(...(areas.length ? areas : [area()]));
const scene = (beds) => ({ name: 'Fixture garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds });

const saveBeds = async (beds, version) =>
  (
    await db.query('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      gardenId,
      draftId,
      version,
      crypto.randomUUID(),
      'Plan',
      scene(beds),
    ])
  ).rows[0];

// The owner saves the draft with a planted bed moved to x 20, as version 1.
async function startDraft() {
  await db.as(owner);
  return saveBeds([{ ...bed, xCm: 20, areaPlan: cropPlan() }], null);
}

const stored = async () =>
  (await db.query('select document,version from public.garden_drafts where id=$1', [draftId])).rows[0];

// The validators are internal, so the agreement checks run as the superuser.
const serverValid = async (value, size = bed) =>
  (
    await db.query('select private.valid_area_plans($1) as valid', [
      JSON.stringify([{ ...bed, ...size, areaPlan: value }]),
    ])
  ).rows[0].valid;

const candidates = async (value) =>
  Number((await db.query('select private.pattern_row_candidates($1) as count', [JSON.stringify(value)])).rows[0].count);

// The client and the database must accept the same plans and count the same plants.
async function agree(value, size = bed, label = '') {
  const valid = !model.validateAreaPlan(value, { ...bed, ...size });
  assert.equal(await serverValid(value, size), valid, label);
  if (valid && value.areas.length)
    assert.equal(
      await candidates(value.areas[0]),
      model.previewAreaPlan(value, { ...bed, ...size }).points.length,
      label,
    );
  return valid;
}

test('owners and shared editors save a bed with its plan in one step; a stale save changes nothing', async () => {
  await db.as(owner);
  const first = await saveBeds([{ ...bed, areaPlan: cropPlan() }], null);
  assert.equal(first.version, 1);
  assert.deepEqual(first.document.beds[0].areaPlan, cropPlan());
  await db.as(editor);
  const loaded = (await stored()).document.beds[0];
  assert.equal(model.previewAreaPlan(loaded.areaPlan, loaded).points.length, 12);
  const custom = cropPlan(area({ plantSpacingCm: 10, rowSpacingCm: 15 }));
  const updated = await saveBeds([{ ...bed, xCm: 20, areaPlan: custom }], 1);
  assert.equal(updated.version, 2);
  assert.equal(
    updated.document.beds[0].areaPlan.areas[0].pattern.plant.plantSpacingCm,
    30,
    'the catalogue snapshot keeps its own spacing',
  );
  await db.as(owner);
  await rejectsWith(saveBeds([bed], 1), '40001');
  assert.deepEqual(
    (await stored()).document.beds,
    [{ ...bed, xCm: 20, areaPlan: custom }],
    'stale changes cannot erase a shared plan',
  );
});

test('database and client reject malformed plans, overlaps, off-grid areas, overflow and excessive point counts', async () => {
  await db.as();
  const invalid = [
    null,
    {},
    { ...cropPlan(), version: 7 },
    { ...cropPlan(), respectAreaSpacing: true },
    { ...cropPlan(), areas: null },
    patternPlan(null),
    cropPlan(area({ xCm: 1 })),
    cropPlan(area({ widthCm: 105 })),
    cropPlan(area({ plantSpacingCm: 0 })),
    cropPlan(area({ rowSpacingCm: '15' })),
    cropPlan(area(), area({ id: 'area-b' })),
    cropPlan(area({ plant: null })),
    cropPlan(area({ plant: { ...snapshot, familyVersion: 0 } })),
    cropPlan(area({ widthCm: 5, lengthCm: 5 })),
    cropPlan(area({ rowDirection: 'diagonal' })),
    cropPlan(area({ kind: 'hedge' })),
    cropPlan(
      ...Array.from({ length: 13 }, (_, index) =>
        area({ id: `area-${index}`, yCm: index * 5, lengthCm: 5, rowDirection: 'width', rowCount: null }),
      ),
    ),
  ];
  for (const value of invalid) {
    assert.ok(model.validateAreaPlan(value, bed), JSON.stringify(value));
    assert.equal(await serverValid(value), false, JSON.stringify(value));
  }
  assert.equal(await agree(patternPlan()), true, 'a plan may have no areas');
  const huge = { widthCm: 1000, lengthCm: 1000 };
  const oversized = cropPlan(area({ ...huge, rowCount: null, plantSpacingCm: 0.5, rowSpacingCm: 0.5 }));
  assert.equal(await agree(oversized, huge), false);
  // Plans from before version 6, stored on the bed or as an older area plan, are not accepted.
  for (const legacy of [1, 2, 3, 4, 5].map((version) => planV5({ version }))) {
    assert.equal(
      (
        await db.query('select private.valid_area_plans($1) as valid', [
          JSON.stringify([{ ...bed, plantingPlan: legacy }]),
        ])
      ).rows[0].valid,
      false,
    );
    assert.equal(await serverValid({ ...cropPlan(), version: legacy.version }), false);
  }
  const { version } = await startDraft();
  for (const value of [cropPlan(area({ xCm: 1 })), oversized, { ...cropPlan(), version: 5 }])
    await rejectsWith(saveBeds([{ ...bed, areaPlan: value }], version), '22023');
  await rejectsWith(saveBeds([{ ...bed, plantingPlan: planV5() }], version), '22023');
  const loaded = await stored();
  assert.equal(loaded.version, version);
  assert.equal(loaded.document.beds[0].xCm, 20, 'failed saves leave the previous layout intact');
});

test('client and database agree for varied dimensions, directions and fractional or custom spacing', async () => {
  await db.as();
  let accepted = 0;
  for (let index = 0; index < 24; index++) {
    const size = { widthCm: 10 + index * 5, lengthCm: 20 + (index % 5) * 25 };
    const value = cropPlan(
      area({
        ...size,
        rowDirection: index % 2 ? 'width' : 'length',
        rowCount: null,
        plantSpacingCm: [5, 12.5, 30, 45][index % 4],
        rowSpacingCm: [10, 22.5, 40][index % 3],
      }),
    );
    accepted += await agree(value, size, JSON.stringify(size));
  }
  assert.ok(accepted >= 12 && accepted < 24, 'the cases cover both outcomes');
});

test('database accepts independent directions and custom row counts, rejecting impossible or malformed controls', async () => {
  await db.as();
  const draft = cropPlan(
    area({ widthCm: 50, rowCount: 3 }),
    area({ id: 'area-b', xCm: 50, widthCm: 50, rowDirection: 'width', rowCount: 2 }),
  );
  assert.equal(model.validateAreaPlan(draft, bed), null);
  assert.equal(await serverValid(draft), true);
  for (const rowCount of [0, -1, 1.5, 16, 20001, '3', undefined]) {
    const value = cropPlan(area({ rowCount }));
    assert.ok(model.validateAreaPlan(value, bed), String(rowCount));
    assert.equal(await serverValid(value), false, String(rowCount));
  }
  for (let index = 0; index < 20; index++) {
    const size = { widthCm: 30 + index * 5, lengthCm: 40 + index * 10 };
    const value = cropPlan(
      area({
        ...size,
        rowDirection: index % 2 ? 'width' : 'length',
        rowCount: index % 3 ? 1 : null,
        plantSpacingCm: 12.5,
      }),
    );
    await agree(value, size, JSON.stringify(size));
  }
  const tiny = { widthCm: 25, lengthCm: 25 };
  assert.equal(await agree(cropPlan(area({ ...tiny, rowCount: null })), tiny), false);
  const { version } = await startDraft();
  const saved = await saveBeds([{ ...bed, areaPlan: draft }], version);
  assert.deepEqual(saved.document.beds[0].areaPlan, draft);
});

test('rows keep 15 cm minimum borders and match client capacity in both directions', async () => {
  await db.as();
  let accepted = 0;
  for (let index = 0; index < 32; index++) {
    const size = { widthCm: 25 + index * 5, lengthCm: 30 + index * 5 };
    const value = cropPlan(
      area({
        ...size,
        rowCount: [null, 1, 2, 4][index % 4],
        rowDirection: index % 3 ? 'width' : 'length',
        plantSpacingCm: [12.5, 30][index % 2],
        rowSpacingCm: [22.5, 40, 80][index % 3],
      }),
    );
    if (!(await agree(value, size, JSON.stringify(size)))) continue;
    accepted++;
    const rows = value;
    assert.ok(
      model
        .getAreaMeasurements(rows, rows.areas[0], size)
        .filter((item) => item.kind === 'border')
        .every((item) => item.distanceCm >= 15),
    );
  }
  assert.ok(accepted >= 16 && accepted < 32, 'the cases cover both outcomes');
  assert.equal(await agree(cropPlan(area({ widthCm: 35, rowCount: 2 }))), true);
  assert.equal(await agree(cropPlan(area({ widthCm: 30, rowCount: 2 }))), false);
});

test('client and database agree on per-plant border distances, the 15 cm default and malformed snapshots', async () => {
  await db.as();
  for (const borderDistanceCm of [5, 10, 15, 25, 40, 50, 100])
    for (const rowDirection of ['length', 'width'])
      for (const rowCount of [null, 1, 2, 4]) {
        const value = cropPlan(area({ rowDirection, rowCount, plant: { ...snapshot, borderDistanceCm } }));
        if (!(await agree(value, bed, JSON.stringify({ borderDistanceCm, rowDirection, rowCount })))) continue;
        const rows = value;
        assert.ok(
          model
            .getAreaMeasurements(rows, rows.areas[0], bed)
            .filter((item) => item.kind === 'border')
            .every((item) => item.distanceCm >= borderDistanceCm),
        );
      }
  const points = (value) => model.previewAreaPlan(value, bed).points.map(({ xCm, yCm }) => ({ xCm, yCm }));
  assert.deepEqual(points(cropPlan()), points(cropPlan(area({ plant: { ...snapshot, borderDistanceCm: 15 } }))));
  // oxlint-disable-next-line no-loss-of-precision -- deliberately past the largest safe integer
  for (const borderDistanceCm of [null, 0, -5, 12, 12.5, '15', 9007199254740995]) {
    const value = cropPlan(area({ plant: { ...snapshot, borderDistanceCm } }));
    assert.ok(model.validateAreaPlan(value, bed), String(borderDistanceCm));
    assert.equal(await serverValid(value), false, String(borderDistanceCm));
  }
});

test('bed resizing cannot crop saved planting areas, plans can be cleared, and revoked editors lose access', async () => {
  const { version } = await startDraft();
  await rejectsWith(saveBeds([{ ...bed, widthCm: 95, areaPlan: cropPlan() }], version), '22023');
  const cleared = await saveBeds([bed], version);
  assert.equal(cleared.version, version + 1);
  assert.deepEqual(cleared.document.beds, [bed]);
  await db.query('select public.unshare_garden($1,$2)', [gardenId, editor]);
  await db.as(editor);
  await rejectsWith(saveBeds([{ ...bed, areaPlan: cropPlan() }], version + 1), '42501');
  assert.equal((await db.query('select id from public.gardens where id=$1', [gardenId])).rows.length, 0);
  assert.equal((await db.query('select id from public.garden_drafts where id=$1', [draftId])).rows.length, 0);
  await rejectsWith(db.query('select private.valid_area_plans($1)', [JSON.stringify([bed])]), '42501');
  await db.as(null, 'anon');
  await rejectsWith(db.query('select private.valid_area_plans($1)', [JSON.stringify([bed])]), '42501');
  await db.as();
  assert.deepEqual((await stored()).document.beds, [bed]);
});
