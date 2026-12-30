/*
 * An area's maximum number of plants: the plants never pass it whatever the size of the area,
 * they reach it when there is room, and they fill the area from border to border.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/patterns.ts', 'plant-limit');
after(cleanupModules);

const drawn = (area) => {
  const { error, points, areas } = model.previewPlan(patternPlan(area), area);
  assert.equal(error, null, JSON.stringify(area));
  const { rows, plants } = areas.get(area.id);
  assert.equal(plants, points.length);
  const perRow = Array.from({ length: rows }, (_, row) => points.filter((point) => point.rowIndex === row).length);
  return { points, rows, plants, perRow };
};

test('an area made larger spreads the same plants instead of adding more', () => {
  const area = patternArea('single', { widthCm: 100, lengthCm: 100, maxPlants: 6 });
  const small = drawn(area);
  const large = drawn({ ...area, lengthCm: 400 });
  assert.deepEqual(
    [small.perRow, large.perRow],
    [
      [3, 3],
      [3, 3],
    ],
  );
  // The outer plants stay 15 cm from the borders, and the middle one goes halfway.
  assert.deepEqual(
    large.points.slice(0, 3).map((point) => point.yCm),
    [15, 200, 385],
  );
  assert.equal(drawn({ ...area, lengthCm: 400, maxPlants: undefined }).plants, 26);
  assert.deepEqual(model.plantGaps({ ...area, lengthCm: 400 }, 'single'), { smallestCm: 185, widestCm: 185 });
});

test('a smaller area holds what fits, and a maximum it does not reach changes nothing', () => {
  const area = patternArea('single', { lengthCm: 60 });
  assert.deepEqual(drawn({ ...area, maxPlants: 6 }).points, drawn(area).points);
  assert.equal(drawn({ ...area, maxPlants: 6 }).plants, 4);
});

test('plants that do not divide evenly between the rows are all planted', () => {
  assert.deepEqual(drawn(patternArea('single', { maxPlants: 7 })).perRow, [4, 3]);
  assert.deepEqual(model.plantGaps(patternArea('single', { maxPlants: 7 }), 'single'), {
    smallestCm: 55,
    widestCm: 85,
  });
  const three = drawn(patternArea('single', { rowCount: 3, lengthCm: 400, maxPlants: 10 }));
  assert.deepEqual(three.perRow, [4, 3, 3]);
});

test('a chosen number of rows stays while each can hold a plant', () => {
  assert.deepEqual(drawn(patternArea('single', { rowCount: 5, maxPlants: 5 })).perRow, [1, 1, 1, 1, 1]);
  assert.deepEqual(drawn(patternArea('single', { rowCount: 5, maxPlants: 3 })).perRow, [1, 1, 1]);
});

test('automatic rows thin out with the plants along them', () => {
  const square = { widthCm: 330, lengthCm: 330, rowCount: null, rowSpacingCm: 30 };
  assert.deepEqual(drawn(patternArea('single', square)).perRow, Array(11).fill(11));
  assert.deepEqual(drawn(patternArea('single', { ...square, maxPlants: 9 })).perRow, [3, 3, 3]);
  assert.deepEqual(drawn(patternArea('single', { ...square, maxPlants: 1 })).perRow, [1]);
});

test('every crop of a mixed pattern keeps a plant', () => {
  const alternating = drawn(patternArea('alternating', { maxPlants: 2 }));
  assert.deepEqual(new Set(alternating.points.map((point) => point.componentId)), new Set(['a', 'b']));
});

test('the maximum counts the plants of the crops of a mixed pattern together', () => {
  const inRow = drawn(patternArea('in-row', { rowCount: 5, maxPlants: 5 }));
  assert.deepEqual(inRow.perRow, [3, 2]);
});

test('a mixed pattern refuses a maximum of fewer plants than it has crops', () => {
  for (const kind of ['alternating', 'in-row'])
    assert.deepEqual(model.validateAreaPlan(patternPlan(patternArea(kind, { maxPlants: 1 })), bed), {
      key: 'planting.validation.maxPlants',
    });
});

test('the plants never pass the maximum, and reach it when there is room', () => {
  for (const kind of ['single', 'alternating', 'in-row'])
    for (const rowCount of [null, 2, 4])
      for (const lengthCm of [100, 200, 450])
        for (let maxPlants = 2; maxPlants <= 40; maxPlants++) {
          const area = patternArea(kind, { rowCount, lengthCm, maxPlants });
          const all = drawn({ ...area, maxPlants: undefined }).plants;
          const { plants, perRow } = drawn(area);
          assert.equal(plants, Math.min(all, maxPlants), JSON.stringify({ kind, rowCount, lengthCm, maxPlants }));
          assert.ok(Math.min(...perRow) >= 1);
        }
});

test('an area split in two shares its maximum between the halves', () => {
  const size = { widthCm: 100, lengthCm: 200 };
  const { plan } = model.splitPlanArea(patternPlan(patternArea('single', { maxPlants: 7 })), 'area-a', size);
  assert.deepEqual(
    plan.areas.map((area) => area.maxPlants),
    [4, 3],
  );
  const one = model.splitPlanArea(patternPlan(patternArea('single', { maxPlants: 1 })), 'area-a', size);
  assert.equal(one.error.key, 'planting.validation.splitFit');
});
