import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { activityKey } = await loadModule('src/domain/activities/activityProposals.ts', 'activity-key');
after(cleanupModules);

const crop = (after, before = null) => ({ facet: 'crop', bed: 'bed-a', area: 'area-a', before, after });

const planting = (after, before) => ({
  type: 'planting',
  bedId: 'bed-a',
  areaId: 'area-a',
  changes: [crop(after, before)],
});

// What `private.area_crop` gives for an area: everything but its identity, position and mulch.
const rows = (id, plantSpacingCm) => ({
  kind: 'rows',
  purpose: 'crop',
  rowDirection: 'length',
  rowCount: null,
  rowSpacingCm: 30,
  pattern: { kind: 'single', crop: { id, name: id }, plantSpacingCm },
});

const mixture = {
  kind: 'broadcast',
  purpose: 'green_manure',
  sowing: {
    kind: 'mixture',
    mixture: { id: 'autumn', components: [{ crop: { id: 'phacelia', name: 'Phacelia' }, share: 1 }] },
  },
  density: 2,
  densityUnit: 'g_m2',
};

const layer = (material, depthCm) => ({ id: 'layer', material: { id: material, name: material }, depthCm });

const mulch = (after) => ({
  type: 'mulch',
  bedId: 'bed-a',
  areaId: 'area-a',
  changes: [{ facet: 'mulch', bed: 'bed-a', area: 'area-a', before: [], after }],
});

const bounds = (widthCm) => ({ xCm: 0, yCm: 0, widthCm, lengthCm: 200 });

const wholeGarden = (bed, before, after) => ({
  type: 'layout',
  changes: [{ facet: 'bed', bed, area: null, before, after }],
});

const line = (planned, count) => ({
  crop: { id: 'basil', name: 'Basil' },
  planned,
  buffer: 0.2,
  sources: [{ bedId: 'bed-a', areaId: 'area-a', count }],
});

test('a proposal keeps its key when the values of its layout change', () => {
  assert.equal(
    activityKey(planting({ pattern: { kind: 'single', plantSpacingCm: 30 } })),
    activityKey(planting({ pattern: { kind: 'single', plantSpacingCm: 40 } })),
  );
  assert.equal(activityKey(planting(rows('basil', 30))), activityKey(planting(rows('basil', 40))));
  assert.equal(activityKey(mulch([layer('straw', 5)])), activityKey(mulch([layer('straw', 8)])));
  assert.equal(
    activityKey(wholeGarden('bed-a', bounds(100), bounds(120))),
    activityKey(wholeGarden('bed-a', bounds(100), bounds(140))),
  );
  assert.equal(
    activityKey({ type: 'seedbed_sowing', seedbedLines: [line(10, 8)] }),
    activityKey({ type: 'seedbed_sowing', seedbedLines: [line(14, 12)] }),
  );
});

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
    { type: 'seedbed_sowing', seedbedLines: [line(10, 8)] },
    { type: 'seedbed_sowing', seedbedLines: [{ ...line(10, 8), crop: { id: 'basil', cultivarId: 'genovese' } }] },
  ].map(activityKey);
  assert.equal(new Set(keys).size, keys.length);
});

test("a proposal's key names what its changes put in place, the bed they touch and whether they add or remove", () => {
  const keys = [
    planting(rows('basil', 30)),
    planting(rows('leek', 30)),
    planting(mixture),
    planting(null, rows('artichoke', 30)),
    mulch([layer('straw', 5)]),
    mulch([layer('wood-chips', 5)]),
    mulch([]),
    wholeGarden('bed-a', bounds(100), bounds(120)),
    wholeGarden('bed-b', bounds(100), bounds(120)),
    wholeGarden('bed-a', null, bounds(120)),
    wholeGarden('bed-a', bounds(100), null),
  ].map(activityKey);
  assert.equal(new Set(keys).size, keys.length);
});

test('each layer of a mulch laid a layer at a time has its own key, however many there are', () => {
  const laying = (number, of) => {
    const [change] = mulch(['straw', 'leaves', 'straw'].slice(0, number).map((name) => layer(name))).changes;
    return activityKey({ ...mulch([]), changes: [{ ...change, layer: { number, of } }] });
  };
  assert.notEqual(laying(2, 3), laying(3, 3));
  assert.equal(laying(2, 3), laying(2, 2));
});
