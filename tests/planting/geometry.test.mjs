import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../auth/helpers.mjs';
import { areaV2, bed, planV5 } from './fixtures.mjs';

const model = await loadModule('tests/planting/modules.ts', 'planting');
after(cleanupModules);

test('the default row direction follows the longer side of the bed', () => {
  assert.equal(model.defaultRowDirection(bed), 'length');
  assert.equal(model.defaultRowDirection({ widthCm: 200, lengthCm: 100 }), 'width');
});

test('rejects invalid per-area row controls and preserves zero capacity inside the border', () => {
  for (const rowCount of [0, -1, 1.5, 20001, undefined])
    assert.ok(model.validatePlantingPlan(planV5({ areas: [areaV2({ rowCount })] }), bed));
  assert.ok(model.validatePlantingPlan(planV5({ areas: [areaV2({ rowDirection: undefined })] }), bed));
  const small = { widthCm: 25, lengthCm: 25 };
  assert.equal(model.previewPlanting(planV5({ areas: [areaV2(small)] }), small).points.length, 0);
  const smallest = { widthCm: 30, lengthCm: 30 };
  assert.equal(model.previewPlanting(planV5({ areas: [areaV2(smallest)] }), smallest).points.length, 1);
});

test('rounds fractional spacing up to the grid and supports denser plan-specific overrides', () => {
  const custom = planV5({ areas: [areaV2({ plantSpacingCm: 12.5, rowSpacingCm: 15 })] });
  const preview = model.previewPlanting(custom, bed);
  assert.ok(preview.points.length > model.previewPlanting(planV5({ areas: [areaV2()] }), bed).points.length);
  assert.equal(preview.points[1].yCm - preview.points[0].yCm, 15);
  assert.equal(custom.areas[0].plant.plantSpacingCm, 30, 'catalogue snapshot is retained');
});

test('areas can split without overlap and enlarging the bed does not expand saved areas', () => {
  const halves = model.splitArea(areaV2(), 'area-b');
  assert.equal(halves[0].lengthCm + halves[1].lengthCm, 200);
  assert.equal(halves[1].yCm, 100);
  assert.equal(model.validatePlantingPlan(planV5({ areas: halves }), bed), null);
  assert.equal(model.freeArea(bed, [areaV2()]), null);
  assert.ok(model.freeArea(bed, [halves[0]]));
  assert.equal(
    model.previewPlanting(planV5(), { widthCm: 150, lengthCm: 250 }).points.length,
    model.previewPlanting(planV5(), bed).points.length,
    'enlarging the bed does not silently expand saved areas',
  );
});

test('companion cautions are saved as advice and never block a plan', () => {
  const first = areaV2({ widthCm: 50 }),
    second = areaV2({
      id: 'area-b',
      xCm: 50,
      widthCm: 50,
      plant: { ...areaV2().plant, id: 'type-b', familyId: 'family-b' },
    });
  const draft = planV5({ areas: [first, second] });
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
  assert.equal(model.previewPlanting({ ...draft, advice }, bed).error, null);
});

test('invalid inputs and oversized plans fail promptly without partial counts or enormous allocations', () => {
  for (const bad of [
    planV5({ areas: [null] }),
    planV5({ areas: [areaV2({ plantSpacingCm: 0 })] }),
    planV5({ areas: [areaV2({ xCm: 1 })] }),
    planV5({ areas: [areaV2(), areaV2({ id: 'area-b' })] }),
    planV5({ areas: [areaV2({ widthCm: 105 })] }),
  ])
    assert.ok(model.validatePlantingPlan(bad, bed));
  const huge = { widthCm: 100000000, lengthCm: 100000000 };
  const preview = model.previewPlanting(
    planV5({ areas: [areaV2({ ...huge, plantSpacingCm: 5, rowSpacingCm: 5, rowCount: null })] }),
    huge,
  );
  assert.match(preview.error, /exceeds/);
  assert.equal(preview.points.length, 0);
  assert.deepEqual(preview.counts, [{ plants: 0, rows: 0 }]);
});

test('plans from before the current format are refused', () => {
  for (const version of [1, 2, 3, 4])
    assert.ok(model.validatePlantingPlan(planV5({ version }), bed), `version ${version}`);
});
