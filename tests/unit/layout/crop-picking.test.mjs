/*
 * What the bed editor's area builders draw on when a crop or a mixture is picked: one row
 * spacing for a crop that has none of its own, a split that says what it did, and a mixture
 * snapshot that returns its problem instead of throwing it.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, bed, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/crop-picking-modules.ts', 'crop-picking').catch(() => ({}));

after(cleanupModules);

const todo = { todo: 'red: one row spacing, a split result and a mixture result (Stage 6)' };

const noSpacing = { ...snapshot, rowSpacingCm: null };

test('a picked crop brings its own row spacing, else the area keeps its own, else the fallback', todo, () => {
  const { rowSpacingFor, FALLBACK_ROW_SPACING_CM } = model;
  assert.equal(rowSpacingFor({ ...snapshot, rowSpacingCm: 35 }, rows({ rowSpacingCm: 45 })), 35);
  assert.equal(rowSpacingFor(noSpacing, rows({ rowSpacingCm: 45 })), 45);
  assert.equal(rowSpacingFor(noSpacing, rows({ rowSpacingCm: 0 })), FALLBACK_ROW_SPACING_CM);
  assert.equal(rowSpacingFor(noSpacing, broadcast()), FALLBACK_ROW_SPACING_CM);
  assert.equal(rowSpacingFor(noSpacing, undefined), FALLBACK_ROW_SPACING_CM);
});

test('a split gives the new plan and the area to select, its problem, or nothing', todo, () => {
  const plan = areaPlan(rows({ id: 'area-a' }));
  assert.equal(model.splitPlanArea(plan, 'missing', bed), null);
  const split = model.splitPlanArea(plan, 'area-a', bed);
  assert.deepEqual(Object.keys(split).sort(), ['plan', 'selectedId']);
  assert.equal(split.plan.areas.at(-1).id, split.selectedId);
  const small = model.splitPlanArea(areaPlan(rows({ id: 'area-a', widthCm: 5, lengthCm: 5 })), 'area-a', bed);
  assert.deepEqual(Object.keys(small), ['error']);
});

test('a mixture naming a crop the catalogue lacks returns that problem instead of throwing it', todo, () => {
  const catalogue = {
    isAdmin: false,
    families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1 }],
    plants: [],
    cultivars: [],
    rules: [],
  };
  const mixture = {
    id: 'mix',
    name: 'Mix',
    notes: '',
    version: 1,
    components: [{ cropId: 'gone', cultivarId: null, percentage: 100 }],
  };
  assert.deepEqual(model.snapshotSeedMixture(mixture, catalogue), {
    error: { key: 'catalogue.mixtureReferenceMissing' },
  });
});
