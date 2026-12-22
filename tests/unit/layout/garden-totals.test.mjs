import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { gardenTotals } = await loadModule('src/domain/layout/gardenTotals.ts', 'garden-totals');
after(cleanupModules);
const first = { lengthCm: 100 };
const second = { id: 'area-b', yCm: 100, lengthCm: 100 };

test('garden totals group the same type across beds and areas, and include unplanted beds in the footprint', () => {
  const beds = [
    { ...bed, areaPlan: areaPlan(rows(first), rows(second)) },
    {
      ...bed,
      id: 'bed-b',
      xCm: 150,
      areaPlan: areaPlan(rows(first), rows({ ...second, crop: { ...snapshot, id: 'type-b', name: 'Type B' } })),
    },
    { ...bed, id: 'empty', xCm: 300, widthCm: 50, lengthCm: 100 },
  ];
  const before = structuredClone(beds),
    totals = gardenTotals(beds);
  assert.equal(totals.occupiedAreaCm2, 45000);
  assert.equal(totals.totalPlants, 24);
  assert.deepEqual(totals.crops, [
    { id: 'type-a', name: 'Type A', plants: 18 },
    { id: 'type-b', name: 'Type B', plants: 6 },
  ]);
  assert.deepEqual(totals.invalidBeds, []);
  assert.deepEqual(beds, before);
});

test('the totals count explicit row and spacing overrides', () => {
  const custom = { ...bed, areaPlan: areaPlan(rows({ rowCount: 3, plantSpacingCm: 10 })) };
  assert.equal(gardenTotals([custom]).totalPlants, 54);
});

test('empty and invalid plans have explicit states without losing the bed footprint', () => {
  assert.deepEqual(gardenTotals([]), {
    occupiedAreaCm2: 0,
    totalPlants: 0,
    invalidBeds: [],
    sowings: [],
    mulchAreas: [],
    crops: [],
  });
  const result = gardenTotals([{ ...bed, areaPlan: areaPlan(rows({ plantSpacingCm: 0 })) }]);
  assert.equal(result.occupiedAreaCm2, 20000);
  assert.deepEqual(result.invalidBeds, [bed.name]);
});
