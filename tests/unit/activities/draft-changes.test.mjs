import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, component, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { removeDraftPlanting } = await loadModule('src/domain/activities/removeDraftPlanting.ts', 'remove-planting');

const { undoDraftActivityChanges, replacingAreas } = await loadModule(
  'src/domain/activities/undoDraftActivityChanges.ts',
  'undo-changes',
);

after(cleanupModules);

// The refusal carries its message key, so any screen words it in the reader's language.
const changed = { messageKey: 'planning.removalChanged' };
const leek = { id: 'leek', name: 'Leek', typeVersion: 1 };

const leekArea = (id, values = {}) =>
  patternArea('single', { id, pattern: { kind: 'single', crop: leek, plantSpacingCm: 30 }, ...values });

const garden = (areas, seedbed) => ({
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed,
});

const link = (areaId, values = {}) => ({ bedId: bed.id, areaId, cropKey: 'leek', transplantOnly: true, ...values });
const source = (areaId, count) => ({ bedId: bed.id, areaId, count });

const transplant = (...sources) => ({
  activityType: 'transplant',
  seedbedLines: [{ crop: leek, planned: 0, buffer: 0, sources }],
});

const areasOf = (document) => document.beds[0].areaPlan.areas;

test('a removed transplant takes its crop out and deletes the area it leaves empty', () => {
  const document = garden([leekArea('rows-1')], { links: [link('rows-1')], manual: [] });
  const removed = removeDraftPlanting(document, [transplant(source('rows-1', 6))]);
  assert.deepEqual(areasOf(removed), []);
  assert.deepEqual(removed.seedbed.links, []);
});

test('a sowing removed on its own keeps its crop in place, to be transplanted from elsewhere', () => {
  const document = garden([leekArea('rows-1')], { links: [link('rows-1')], manual: [] });
  const sowing = {
    activityType: 'seedbed_sowing',
    seedbedLines: [{ crop: leek, planned: 6, buffer: 0, sources: [source('rows-1', 6)] }],
  };
  const removed = removeDraftPlanting(document, [sowing]);
  assert.equal(areasOf(removed).length, 1);
  assert.deepEqual(removed.seedbed.links, [link('rows-1')]);
});

test('removing a sowing whose spare seeds were changed elsewhere is refused', () => {
  const document = garden([leekArea('rows-1')], { links: [link('rows-1')], manual: [{ crop: leek, seeds: 3 }] });
  const sowing = {
    activityType: 'seedbed_sowing',
    seedbedLines: [{ crop: leek, planned: 8, buffer: 2, sources: [source('rows-1', 6)] }],
  };
  assert.throws(() => removeDraftPlanting(document, [sowing]), changed);
});

test('removing a transplant whose area no longer holds the crop is refused', () => {
  const other = patternArea('single', { id: 'rows-1' });
  const document = garden([other], { links: [link('rows-1')], manual: [] });
  assert.throws(() => removeDraftPlanting(document, [transplant(source('rows-1', 6))]), changed);
});

test('removing a transplant whose area or bed was deleted since is refused', () => {
  const areaGone = garden([leekArea('rows-2')], { links: [link('rows-1')], manual: [] });
  assert.throws(() => removeDraftPlanting(areaGone, [transplant(source('rows-1', 6))]), changed);

  const bedGone = { ...garden([], { links: [link('rows-1', { bedId: 'gone' })], manual: [] }), beds: [] };
  const fromGone = {
    activityType: 'transplant',
    seedbedLines: [{ crop: leek, planned: 0, buffer: 0, sources: [{ bedId: 'gone', areaId: 'rows-1', count: 6 }] }],
  };
  assert.throws(() => removeDraftPlanting(bedGone, [fromGone]), changed);
});

test('removing one crop of a mixed row drops the positions the new row does not have', () => {
  const crop = component('b').crop;
  // Row 0 holds crop a, row 1 crop b, one position of each planted.
  const area = patternArea('alternating', { id: 'rows-1', occupiedPlantPositions: ['0:0:0', '1:1:0'] });
  const document = garden([area], {
    links: [{ bedId: bed.id, areaId: 'rows-1', cropKey: crop.id, transplantOnly: true }],
    manual: [],
  });
  const removal = {
    activityType: 'transplant',
    seedbedLines: [{ crop, planned: 0, buffer: 0, sources: [source('rows-1', 4)] }],
  };
  const [left] = areasOf(removeDraftPlanting(document, [removal]));
  assert.equal(left.pattern.kind, 'single');
  assert.deepEqual(left.occupiedPlantPositions, ['0:0:0']);
});

test('removing the first crop of a mixed row keeps the planted positions of the crop after it', () => {
  const crop = component('b').crop;
  // Row 0 holds crop b, not planted yet; row 1 holds crop a, planted.
  const area = patternArea('alternating', {
    id: 'rows-1',
    pattern: { kind: 'alternating', components: [component('b'), component('a')] },
    occupiedPlantPositions: ['1:1:0', '1:1:1'],
  });
  const document = garden([area], {
    links: [{ bedId: bed.id, areaId: 'rows-1', cropKey: crop.id, transplantOnly: true }],
    manual: [],
  });
  const removal = {
    activityType: 'transplant',
    seedbedLines: [{ crop, planned: 0, buffer: 0, sources: [source('rows-1', 4)] }],
  };
  const [left] = areasOf(removeDraftPlanting(document, [removal]));
  assert.equal(left.pattern.kind, 'single');
  assert.deepEqual(left.occupiedPlantPositions, ['1:0:0', '1:0:1'], 'crop a stays planted in row 1');
});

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

test('undoing the deletion of a bed brings it back last, and the beds it did not touch stay as they are', () => {
  const second = { ...bed, id: 'bed-2', name: 'Second', xCm: 200, areaPlan: patternPlan() };
  const third = { ...bed, id: 'bed-3', name: 'Third', xCm: 400, areaPlan: patternPlan() };
  const base = { ...garden([]), beds: [bed, second, third] };
  const document = { ...garden([]), beds: [bed, { ...third, name: 'Renamed' }] };
  const change = { bed: second.id, facet: 'bed', before: {}, after: null };

  const restored = undoDraftActivityChanges(document, base, [change]);

  assert.deepEqual(
    restored.beds.map((each) => each.name),
    [bed.name, 'Renamed', 'Second'],
  );
  assert.equal(document.beds.length, 2);
});

test('the areas that replace a recorded one are those laid over it, not the others added beside it', () => {
  const [old, again, beside] = [
    leekArea('old'),
    leekArea('again'),
    leekArea('beside', { yCm: leekArea('old').lengthCm }),
  ];
  const change = (area, before, after) => ({ facet: 'area', bed: bed.id, area, before, after });
  const [base, planned] = [garden([old]), garden([again, beside])];
  const added = [change('again', null, again), change('beside', null, beside)];
  assert.deepEqual(replacingAreas(planned, base, [change('old', old, null), ...added]), [
    { bedId: bed.id, areaId: 'again' },
  ]);
  assert.deepEqual(replacingAreas(planned, base, added), []);
});
