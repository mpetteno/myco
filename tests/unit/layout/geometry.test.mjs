import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/planting-modules.ts', 'planting');
after(cleanupModules);

// A row of one crop; the number of rows is automatic unless given.
const row = (values = {}) => rows({ rowCount: null, ...values });

test('the default row direction follows the longer side of the bed', () => {
  assert.equal(model.defaultRowDirection(bed), 'length');
  assert.equal(model.defaultRowDirection({ widthCm: 200, lengthCm: 100 }), 'width');
});

test('rejects invalid per-area row controls and preserves zero capacity inside the border', () => {
  for (const rowCount of [0, -1, 1.5, 20001, undefined])
    assert.ok(model.validateAreaPlan(areaPlan(row({ rowCount })), bed));
  assert.ok(model.validateAreaPlan(areaPlan(row({ rowDirection: undefined })), bed));
  const small = { widthCm: 25, lengthCm: 25 };
  assert.equal(model.previewPlanting(areaPlan(row(small)), small).points.length, 0);
  const smallest = { widthCm: 30, lengthCm: 30 };
  assert.equal(model.previewPlanting(areaPlan(row(smallest)), smallest).points.length, 1);
});

test('rounds fractional spacing up to the grid and supports denser plan-specific overrides', () => {
  const custom = areaPlan(row({ plantSpacingCm: 12.5, rowSpacingCm: 15 }));
  const preview = model.previewPlanting(custom, bed);
  assert.ok(preview.points.length > model.previewPlanting(areaPlan(row()), bed).points.length);
  assert.equal(preview.points[1].yCm - preview.points[0].yCm, 15);
  assert.equal(custom.areas[0].pattern.plant.plantSpacingCm, 30, 'catalogue snapshot is retained');
});

test('free ground is found beside an area and enlarging the bed does not expand saved areas', () => {
  assert.equal(model.freeArea(bed, [row()]), null);
  assert.ok(model.freeArea(bed, [row({ lengthCm: 100 })]));
  assert.equal(
    model.previewPlanting(areaPlan(rows()), { widthCm: 150, lengthCm: 250 }).points.length,
    model.previewPlanting(areaPlan(rows()), bed).points.length,
    'enlarging the bed does not silently expand saved areas',
  );
});

test('companion cautions are advice and never block a plan', () => {
  const first = row({ widthCm: 50 }),
    second = row({ id: 'area-b', xCm: 50, widthCm: 50, plant: { ...snapshot, id: 'type-b', familyId: 'family-b' } });
  const draft = areaPlan(first, second);
  const catalogue = {
    families: [],
    plants: [],
    isAdmin: false,
    rules: [
      {
        first: { kind: 'family', id: 'family-a' },
        second: { kind: 'family', id: 'family-b' },
        relationship: 'caution',
        notes: 'Fixture warning',
      },
    ],
  };
  const advice = model.planAdvice(draft, catalogue);
  assert.equal(advice[0].relationship, 'caution');
  assert.equal(advice[0].notes, 'Fixture warning');
  assert.equal(model.validateAreaPlan(draft, bed), null);
  assert.equal(model.previewPlanting(draft, bed).error, null);
});

test(
  'two areas of the same crop give no companion advice, with or without a mixed area elsewhere',
  { todo: 'red: same-crop companion cautions vanish once any area of the bed is mixed (Stage 2)' },
  () => {
    const first = row({ widthCm: 30 }),
      second = row({ id: 'area-b', xCm: 30, widthCm: 30 });
    const other = (id, familyId) => ({ id, plant: { ...snapshot, id: `type-${id}`, familyId }, plantSpacingCm: 30 });
    const mixed = row({
      id: 'area-c',
      xCm: 60,
      widthCm: 40,
      pattern: { kind: 'alternating', entries: [other('c', 'family-c'), other('d', 'family-d')] },
    });
    const catalogue = {
      families: [],
      plants: [],
      isAdmin: false,
      rules: [
        {
          first: { kind: 'family', id: 'family-a' },
          second: { kind: 'family', id: 'family-a' },
          relationship: 'caution',
          notes: 'Not with itself',
        },
      ],
    };
    const sameCrop = (advice) =>
      advice.filter((item) => item.firstAreaId === 'area-a' && item.secondAreaId === 'area-b');
    assert.deepEqual(sameCrop(model.planAdvice(areaPlan(first, second), catalogue)), []);
    assert.deepEqual(sameCrop(model.planAdvice(areaPlan(first, second, mixed), catalogue)), []);
  },
);

test('invalid inputs and oversized plans fail promptly without partial counts or enormous allocations', () => {
  for (const bad of [
    areaPlan(null),
    areaPlan(row({ plantSpacingCm: 0 })),
    areaPlan(row({ xCm: 1 })),
    areaPlan(row(), row({ id: 'area-b' })),
    areaPlan(row({ widthCm: 105 })),
  ])
    assert.ok(model.validateAreaPlan(bad, bed));
  const huge = { widthCm: 100000000, lengthCm: 100000000 };
  const preview = model.previewPlanting(areaPlan(row({ ...huge, plantSpacingCm: 5, rowSpacingCm: 5 })), huge);
  assert.match(preview.error, /exceeds/);
  assert.equal(preview.points.length, 0);
  assert.deepEqual(preview.counts, []);
});

test('plans from before the current format are refused', () => {
  for (const version of [1, 2, 3, 4, 5])
    assert.ok(model.validateAreaPlan({ ...areaPlan(rows()), version }, bed), `version ${version}`);
});
