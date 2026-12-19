import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { activityKey } = await loadModule('src/domain/activities/draftActivityPlan.ts', 'activity-key');
after(cleanupModules);

const crop = (after) => ({ facet: 'crop', bed: 'bed-a', area: 'area-a', before: null, after });
const planting = (after) => ({ type: 'planting', bedId: 'bed-a', areaId: 'area-a', changes: [crop(after)] });

const line = (seeds, count) => ({
  crop: { id: 'basil', name: 'Basil' },
  seeds,
  buffer: 0.2,
  sources: [{ bedId: 'bed-a', areaId: 'area-a', count }],
});

test(
  'a proposal keeps its key when the values of its layout change',
  { todo: 'red: the activity key follows the place, not the layout values (Stage 6)' },
  () => {
    assert.equal(
      activityKey(planting({ pattern: { kind: 'single', plantSpacingCm: 30 } })),
      activityKey(planting({ pattern: { kind: 'single', plantSpacingCm: 40 } })),
    );
    assert.equal(
      activityKey({ type: 'seedbed_sowing', seedbedPlan: [line(10, 8)] }),
      activityKey({ type: 'seedbed_sowing', seedbedPlan: [line(14, 12)] }),
    );
  },
);

test('the proposals of one draft keep distinct keys', () => {
  const keys = [
    planting({}),
    { type: 'mulch', bedId: 'bed-a', areaId: 'area-a', changes: [{ ...crop({}), facet: 'mulch' }] },
    { type: 'layout', bedId: 'bed-a', areaId: 'area-a', changes: [{ ...crop({}), facet: 'area' }] },
    { type: 'layout', bedId: 'bed-a', areaId: 'area-a', changes: [{ ...crop({}), facet: 'prepare-area' }] },
    { type: 'layout', bedId: 'bed-a', changes: [{ ...crop({}), facet: 'bed', area: null }] },
    { type: 'layout', changes: [{ ...crop({}), facet: 'garden', bed: null, area: null }] },
    { type: 'transplant', bedId: 'bed-a', areaId: 'area-a', transplantCropKey: 'basil' },
    { type: 'transplant', bedId: 'bed-a', areaId: 'area-a', transplantCropKey: 'leek' },
    { type: 'seedbed_sowing', seedbedPlan: [line(10, 8)] },
    { type: 'seedbed_sowing', seedbedPlan: [{ ...line(10, 8), crop: { id: 'basil', cultivarId: 'genovese' } }] },
  ].map(activityKey);
  assert.equal(new Set(keys).size, keys.length);
});
