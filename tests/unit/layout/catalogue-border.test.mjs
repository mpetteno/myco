import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/planting-modules.ts', 'catalogue-border');
after(cleanupModules);

test('plant-type border distance is captured with the reference and remains independent of later catalogue edits', () => {
  const catalogue = {
    families: [{ id: 'family-a', name: 'Family A', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
    plants: [
      {
        id: 'type-a',
        familyId: 'family-a',
        name: 'Type A',
        version: 1,
        plantSpacingCm: null,
        rowSpacingCm: null,
        borderDistanceCm: 35,
      },
    ],
  };
  const plant = model.snapshotPlant(catalogue.plants[0], catalogue);
  const area = rows({ rowCount: 2, crop: plant }),
    plan = areaPlan(area);
  const before = model.previewPlan(plan, bed);
  assert.deepEqual(
    before.rowGuides.map((row) => row.x1Cm),
    [35, 65],
  );
  assert.deepEqual(model.clearancesOrMinimum(model.rowClearanceSettings(area)), {
    top: 35,
    right: 35,
    bottom: 35,
    left: 35,
  });
  catalogue.plants[0].borderDistanceCm = 5;
  assert.deepEqual(model.previewPlan(structuredClone(plan), bed), before);
  assert.equal(model.snapshotPlant(catalogue.plants[0], catalogue).borderDistanceCm, 5);
});
