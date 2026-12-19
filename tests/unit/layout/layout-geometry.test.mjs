/*
 * The layout's geometry in one module: rectangles that overlap, meet, fit or face one another,
 * and the frame along and across an area's rows; and the row maths split from the plant maths,
 * so a mixed pattern spreads each crop over the same rows without a made-up crop. Rectangles
 * that only touch do not overlap, as the database judges them.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/layout-geometry-modules.ts', 'layout-geometry');

after(cleanupModules);

const rect = (xCm, yCm, widthCm, lengthCm, id) => ({ ...(id ? { id } : {}), xCm, yCm, widthCm, lengthCm });

// An area of one crop: 100 cm wide and 200 long from (10, 20), rows along its length, 10 cm clear all round.
const area = {
  xCm: 10,
  yCm: 20,
  widthCm: 100,
  lengthCm: 200,
  rowDirection: 'length',
  rowCount: null,
  rowSpacingCm: 30,
  plantSpacingCm: 25,
  minimumClearanceCm: 10,
  cropName: 'Lettuce',
};

test('rectangles overlap when they share ground; touching or apart they do not', () => {
  const a = rect(0, 0, 50, 50);
  assert.equal(model.overlaps(a, rect(25, 25, 50, 50)), true);
  assert.equal(model.overlaps(a, rect(10, 10, 5, 5)), true, 'one inside the other');
  assert.equal(model.overlaps(a, rect(50, 0, 50, 50)), false, 'touching at an edge');
  assert.equal(model.overlaps(a, rect(50, 50, 5, 5)), false, 'touching at a corner');
  assert.equal(model.overlaps(a, rect(60, 0, 5, 5)), false);
});

test('the shared ground of two rectangles, and what is left of one once the other is taken out', () => {
  const a = rect(0, 0, 100, 100);
  assert.deepEqual(model.intersect(a, rect(50, 25, 100, 50)), rect(50, 25, 50, 50));
  assert.equal(model.intersect(a, rect(100, 0, 10, 10)), null, 'touching side by side shares nothing');
  assert.equal(model.intersect(a, rect(0, 100, 100, 10)), null, 'touching top to bottom shares nothing');
  const left = model.subtract(a, rect(25, 25, 50, 50));
  assert.equal(
    left.reduce((sum, part) => sum + model.areaCm2(part), 0),
    100 * 100 - 50 * 50,
  );
  assert.ok(left.every((part) => !model.overlaps(part, rect(25, 25, 50, 50))));
  assert.deepEqual(model.subtract(a, rect(200, 0, 10, 10)), [a], 'nothing taken out');
  assert.deepEqual(model.subtract(a, rect(-10, -10, 200, 200)), [], 'all of it taken out');
  assert.equal(model.areaCm2(rect(5, 5, 20, 30)), 600);
});

test('a rectangle fits a size from its corner, to the edge and no further', () => {
  const size = { widthCm: 100, lengthCm: 50 };
  assert.equal(model.contains(size, rect(0, 0, 100, 50)), true);
  assert.equal(model.contains(size, rect(95, 45, 5, 5)), true);
  assert.equal(model.contains(size, rect(96, 0, 5, 5)), false);
  assert.equal(model.contains(size, rect(0, 46, 5, 5)), false);
  assert.equal(model.contains(size, rect(-5, 0, 5, 5)), false);
  assert.equal(model.contains(size, rect(0, -5, 5, 5)), false);
  // 2^53 + 1 rounds to 2^53, so a sum would let this one in.
  assert.equal(
    model.contains({ widthCm: 2 ** 53, lengthCm: 10 }, rect(2 ** 53, 0, 1, 5)),
    false,
    'no sum past the safe integers',
  );
});

test('a rectangle faces a side where it lies in front of it and the two share a stretch along it', () => {
  const bed = rect(100, 100, 50, 50);
  assert.deepEqual(model.facing(bed, rect(20, 120, 30, 100), 'left'), { gapCm: 50, start: 120, end: 150 });
  assert.deepEqual(model.facing(bed, rect(150, 90, 10, 20), 'right'), { gapCm: 0, start: 100, end: 110 });
  assert.deepEqual(model.facing(bed, rect(110, 0, 10, 60), 'top'), { gapCm: 40, start: 110, end: 120 });
  assert.deepEqual(model.facing(bed, rect(0, 170, 400, 5), 'bottom'), { gapCm: 20, start: 100, end: 150 });
  assert.equal(model.facing(bed, rect(20, 150, 30, 10), 'left'), null, 'only a corner meets');
  assert.equal(model.facing(bed, rect(120, 120, 50, 5), 'right'), null, 'it overlaps, so it is not in front');
  assert.equal(model.facing(bed, rect(200, 120, 10, 10), 'left'), null, 'it is on the other side');
});

test('the frame of an area runs along its rows and across them, both ways', () => {
  const alongLength = model.rowFrame(area);
  assert.deepEqual(alongLength, {
    alongWidth: false,
    alongOrigin: 20,
    acrossOrigin: 10,
    alongSize: 200,
    acrossSize: 100,
  });
  assert.deepEqual(model.framePoint(alongLength, 50, 30), { xCm: 30, yCm: 50 });
  const alongWidth = model.rowFrame({ ...area, rowDirection: 'width' });
  assert.deepEqual(alongWidth, {
    alongWidth: true,
    alongOrigin: 10,
    acrossOrigin: 20,
    alongSize: 100,
    acrossSize: 200,
  });
  assert.deepEqual(model.framePoint(alongWidth, 50, 30), { xCm: 50, yCm: 30 });
});

test('the rows of an area lie across it inside its clearances, with no crop needed', () => {
  const positions = model.rowPositions(area);
  assert.deepEqual(positions.frame, model.rowFrame(area));
  assert.deepEqual([positions.rows, positions.rowStep, [0, 1, 2].map(positions.rowPosition)], [3, 30, [30, 60, 90]]);
  assert.deepEqual(
    [positions.row, positions.planted],
    [
      { start: 20, end: 220 },
      { start: 30, lengthCm: 180 },
    ],
  );
  // One to a grid step: 80 cm across the clearances, 180 cm along.
  assert.deepEqual([positions.maxRows, positions.maxColumns], [17, 37]);
  assert.equal(model.rowPositions({ ...area, rowCount: 2 }).rows, 2);
});

test('plants spread over a stretch at their spacing on the grid, centred; none on a stretch too short', () => {
  assert.deepEqual(model.spread(25, { start: 30, lengthCm: 180 }), { start: 35, end: 210, step: 25, count: 8 });
  assert.deepEqual(model.spread(12.5, { start: 0, lengthCm: 30 }), { start: 0, end: 30, step: 15, count: 3 });
  assert.equal(model.spread(25, { start: 30, lengthCm: -5 }).count, 0);
});

// A translator that shows the key and its values.
const t = (key, params) => (params ? `${key}${JSON.stringify(params)}` : key);

// The layout of one crop, with the positions of its first rows.
function layoutOf(input) {
  const layout = model.balancedAreaLayout(input, t);
  return { ...layout, rowPosition: Array.from({ length: Math.min(layout.rows, 5) }, (_, i) => layout.rowPosition(i)) };
}

test('one crop is laid out with the values of the layout before the split', () => {
  assert.deepEqual(layoutOf(area), {
    alongWidth: false,
    alongStart: 35,
    alongEnd: 210,
    columns: 8,
    rows: 3,
    rowPosition: [30, 60, 90],
    plantStep: 25,
    rowStep: 30,
    error: null,
  });
  assert.deepEqual(layoutOf({ ...area, lengthCm: 15, rowCount: 2 }), {
    alongWidth: false,
    alongStart: 40,
    alongEnd: 15,
    columns: 0,
    rows: 2,
    rowPosition: [45, 75],
    plantStep: 25,
    rowStep: 30,
    error: t('planting.validation.fit', { name: 'Lettuce', rows: t('planting.validation.withRows', { count: 2 }) }),
  });
});

test('clearances off the grid, as a draft holds them while they are typed, are measured as before', () => {
  // 100 - 15.3 - 84.7 is 0: room for one plant. Measured from the far end, it is just below 0.
  const draft = {
    ...area,
    xCm: 0,
    yCm: 0,
    widthCm: 100,
    lengthCm: 100,
    rowDirection: 'width',
    rowCount: 5,
    plantSpacingCm: 30,
    minimumClearanceCm: 15,
    clearancesCm: { left: 15.3, right: 84.7 },
  };
  assert.deepEqual(layoutOf(draft), {
    alongWidth: true,
    alongStart: 15.3,
    alongEnd: 15.3,
    columns: 1,
    rows: 5,
    rowPosition: [15, 35, 50, 70, 85],
    plantStep: 30,
    rowStep: 15,
    error: null,
  });
});

test('a mixed row fits when one grid position does, whatever the first crop spacing rounds to', () => {
  for (const kind of ['alternating', 'in-row']) {
    // 30 cm along the rows less 15 cm each end: no room to spare, and a spacing that rounds to 0.
    const area = patternArea(kind, { widthCm: 30, rowDirection: 'width', rowCount: null, clearancesCm: {} });
    const [first, second] = area.pattern.entries;
    const pattern = { ...area.pattern, entries: [{ ...first, plantSpacingCm: 5e-324 }, second] };
    const { error } = model.layoutRowAreas([{ ...area, pattern }], (key) => key);
    assert.equal(error, 'planting.validation.componentFit', kind);
  }
});

test('the rows of a mixed pattern carry only what its crops make of them', () => {
  for (const [kind, candidates, inRow] of [
    ['alternating', 15, null],
    ['in-row', 12, [6, 45]],
  ]) {
    const { layouts, error } = model.layoutRowAreas([patternArea(kind, { xCm: 10, yCm: 20 })], (key) => key);
    assert.equal(error, null, kind);
    const [layout] = layouts;
    assert.deepEqual(
      Object.keys(layout).sort(),
      ['bands', 'candidates', 'error', 'frame', 'inRowBand', 'rowPosition', 'rows'],
      kind,
    );
    assert.deepEqual([layout.rows, [0, 1].map(layout.rowPosition), layout.candidates], [2, [40, 80], candidates], kind);
    assert.deepEqual(
      layout.bands.map((band) => [band.count, band.start, band.end, band.step]),
      [
        [9, 40, 200, 20],
        [6, 45, 195, 30],
      ],
      kind,
    );
    assert.deepEqual(layout.inRowBand && [layout.inRowBand.count, layout.inRowBand.start], inRow, kind);
  }
});
