import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, component, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { removeDraftPlanting } = await loadModule('src/domain/activities/removeDraftPlanting.ts', 'remove-planting');

const { undoDraftActivityChanges } = await loadModule(
  'src/domain/activities/undoDraftActivityChanges.ts',
  'undo-changes',
);

after(cleanupModules);

// The refusal carries its message key, so any screen words it in the reader's language.
const changed = { translationKey: 'timeline.sowingRemovalChanged' };
const leek = { id: 'leek', name: 'Leek', typeVersion: 1 };
const context = { savedSowings: [], references: null };

const leekArea = (id, values = {}) =>
  patternArea('single', { id, pattern: { kind: 'single', plant: leek, plantSpacingCm: 30 }, ...values });

const garden = (areas, seedbed) => ({
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed,
});

const link = (areaId, values = {}) => ({ bedId: bed.id, areaId, cropKey: 'leek', ...values });
const source = (areaId, count) => ({ bedId: bed.id, areaId, count });

const transplant = (...sources) => ({
  activityType: 'transplant',
  seedbedPlan: [{ plant: leek, planned: 0, buffer: 0, sources }],
});

const areasOf = (document) => document.beds[0].areaPlan.areas;

test('a removed transplant takes its crop out and deletes the area it leaves empty', () => {
  const document = garden([leekArea('rows-1')], { links: [link('rows-1', { sowCount: 6 })], manual: [] });
  const removed = removeDraftPlanting(document, [transplant(source('rows-1', 6))], context);
  assert.deepEqual(areasOf(removed), []);
  assert.deepEqual(removed.seedbed.links, []);
});

test('two removed transplants of one crop give back the seeds of both to the manual sowings', () => {
  const document = garden([leekArea('rows-1'), leekArea('rows-2', { xCm: 50, widthCm: 50 })], {
    links: [link('rows-1', { sowCount: 6 }), link('rows-2', { sowCount: 8 })],
    manual: [],
  });
  const removed = removeDraftPlanting(
    document,
    [transplant(source('rows-1', 6)), transplant(source('rows-2', 8))],
    context,
  );
  assert.deepEqual(removed.seedbed.manual, [{ plant: leek, seeds: 14 }]);
});

test('a sowing removed on its own keeps its crop in place, to be transplanted from elsewhere', () => {
  const document = garden([leekArea('rows-1')], { links: [link('rows-1', { sowCount: 6 })], manual: [] });
  const sowing = {
    activityType: 'seedbed_sowing',
    seedbedPlan: [{ plant: leek, planned: 6, buffer: 0, sources: [source('rows-1', 6)] }],
  };
  const removed = removeDraftPlanting(document, [sowing], context);
  assert.equal(areasOf(removed).length, 1);
  assert.deepEqual(removed.seedbed.links, [link('rows-1', { sowCount: 6, transplantOnly: true })]);
});

test('removing a sowing whose spare seeds were changed elsewhere is refused', () => {
  const document = garden([leekArea('rows-1')], { links: [link('rows-1')], manual: [{ plant: leek, seeds: 3 }] });
  const sowing = {
    activityType: 'seedbed_sowing',
    seedbedPlan: [{ plant: leek, planned: 8, buffer: 2, sources: [source('rows-1', 6)] }],
  };
  assert.throws(() => removeDraftPlanting(document, [sowing], context), changed);
});

test('removing a transplant whose area no longer holds the crop is refused', () => {
  const other = patternArea('single', { id: 'rows-1' });
  const document = garden([other], { links: [link('rows-1', { sowCount: 6 })], manual: [] });
  assert.throws(() => removeDraftPlanting(document, [transplant(source('rows-1', 6))], context), changed);
});

test('removing one crop of a mixed row drops its waiting mark and the positions the new row does not have', () => {
  const crop = component('b').plant;
  // Row 0 holds crop a, planted; row 1 holds crop b, waiting for its transplant.
  const area = patternArea('alternating', {
    id: 'rows-1',
    pendingTransplantCropKeys: [crop.id],
    occupiedPlantPositions: ['0:0:0', '1:1:0'],
  });
  const document = garden([area], {
    links: [{ bedId: bed.id, areaId: 'rows-1', cropKey: crop.id, sowCount: 4 }],
    manual: [],
  });
  const removal = {
    activityType: 'transplant',
    seedbedPlan: [{ plant: crop, planned: 0, buffer: 0, sources: [source('rows-1', 4)] }],
  };
  const [left] = areasOf(removeDraftPlanting(document, [removal], context));
  assert.equal(left.pattern.kind, 'single');
  assert.equal(left.pendingTransplantCropKeys, undefined);
  assert.deepEqual(left.occupiedPlantPositions, ['0:0:0']);
});

test(
  'removing the first crop of a mixed row keeps the planted positions of the crop after it',
  { todo: 'red: the kept positions change id and are dropped (Stage 2)' },
  () => {
    const crop = component('b').plant;
    // Row 0 holds crop b, waiting for its transplant; row 1 holds crop a, planted.
    const area = patternArea('alternating', {
      id: 'rows-1',
      pattern: { kind: 'alternating', entries: [component('b'), component('a')] },
      pendingTransplantCropKeys: [crop.id],
      occupiedPlantPositions: ['1:1:0', '1:1:1'],
    });
    const document = garden([area], {
      links: [{ bedId: bed.id, areaId: 'rows-1', cropKey: crop.id, sowCount: 4 }],
      manual: [],
    });
    const removal = {
      activityType: 'transplant',
      seedbedPlan: [{ plant: crop, planned: 0, buffer: 0, sources: [source('rows-1', 4)] }],
    };
    const [left] = areasOf(removeDraftPlanting(document, [removal], context));
    assert.equal(left.pattern.kind, 'single');
    assert.deepEqual(left.occupiedPlantPositions, ['1:0:0', '1:0:1'], 'crop a stays planted in row 1');
  },
);

test('undoing a change that added an area deletes the area', () => {
  const base = garden([leekArea('rows-1')]);
  const document = garden([leekArea('rows-1'), leekArea('rows-2', { xCm: 50, widthCm: 50 })]);
  const change = { bed: bed.id, area: 'rows-2', facet: 'area', before: null, after: {} };
  assert.deepEqual(
    areasOf(undoDraftActivityChanges(document, base, [change])).map((area) => area.id),
    ['rows-1'],
  );
});

test('undoing a change that resized the garden gives back the earlier size', () => {
  const base = garden([]);
  const document = { ...garden([]), dimensions: { widthCm: 800, lengthCm: 500 } };
  const change = { facet: 'garden', before: base.dimensions, after: document.dimensions };
  assert.deepEqual(undoDraftActivityChanges(document, base, [change]).dimensions, base.dimensions);
});
