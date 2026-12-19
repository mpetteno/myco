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

const todo = { todo: 'red: one geometry module and the row maths split from the plants (Stage 6)' };

const model = await loadModule('tests/unit/layout/layout-geometry-modules.ts', 'layout-geometry').catch(() => ({}));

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

test('rectangles overlap when they share ground; touching or apart they do not', todo, () => {
  const a = rect(0, 0, 50, 50);
  assert.equal(model.overlaps(a, rect(25, 25, 50, 50)), true);
  assert.equal(model.overlaps(a, rect(10, 10, 5, 5)), true, 'one inside the other');
  assert.equal(model.overlaps(a, rect(50, 0, 50, 50)), false, 'touching at an edge');
  assert.equal(model.overlaps(a, rect(50, 50, 5, 5)), false, 'touching at a corner');
  assert.equal(model.overlaps(a, rect(60, 0, 5, 5)), false);
});

test('the shared ground of two rectangles, and what is left of one once the other is taken out', todo, () => {
  const a = rect(0, 0, 100, 100);
  assert.deepEqual(model.intersect(a, rect(50, 25, 100, 50)), rect(50, 25, 50, 50));
  assert.equal(model.intersect(a, rect(100, 0, 10, 10)), null, 'touching shares nothing');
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

test('a rectangle fits a size from its corner, to the edge and no further', todo, () => {
  const size = { widthCm: 100, lengthCm: 50 };
  assert.equal(model.contains(size, rect(0, 0, 100, 50)), true);
  assert.equal(model.contains(size, rect(95, 45, 5, 5)), true);
  assert.equal(model.contains(size, rect(96, 0, 5, 5)), false);
  assert.equal(model.contains(size, rect(0, 46, 5, 5)), false);
  assert.equal(model.contains(size, rect(-5, 0, 5, 5)), false);
  assert.equal(model.contains(size, rect(Number.MAX_SAFE_INTEGER, 0, 5, 5)), false, 'no sum past the safe integers');
});

test('a rectangle faces a side where it lies in front of it and the two share a stretch along it', todo, () => {
  const bed = rect(100, 100, 50, 50);
  assert.deepEqual(model.facing(bed, rect(20, 120, 30, 100), 'left'), { gapCm: 50, start: 120, end: 150 });
  assert.deepEqual(model.facing(bed, rect(150, 90, 10, 20), 'right'), { gapCm: 0, start: 100, end: 110 });
  assert.deepEqual(model.facing(bed, rect(110, 0, 10, 60), 'top'), { gapCm: 40, start: 110, end: 120 });
  assert.deepEqual(model.facing(bed, rect(0, 170, 400, 5), 'bottom'), { gapCm: 20, start: 100, end: 150 });
  assert.equal(model.facing(bed, rect(20, 150, 30, 10), 'left'), null, 'only a corner meets');
  assert.equal(model.facing(bed, rect(120, 120, 50, 5), 'right'), null, 'it overlaps, so it is not in front');
  assert.equal(model.facing(bed, rect(200, 120, 10, 10), 'left'), null, 'it is on the other side');
});

test('the frame of an area runs along its rows and across them, both ways', todo, () => {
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

test('the rows of an area lie across it inside its clearances, with no crop needed', todo, () => {
  const positions = model.rowPositions(area);
  assert.deepEqual(positions.frame, model.rowFrame(area));
  assert.deepEqual([positions.rows, positions.rowStep, [0, 1, 2].map(positions.rowPosition)], [3, 30, [30, 60, 90]]);
  assert.deepEqual(
    [positions.row, positions.planted],
    [
      { start: 20, end: 220 },
      { start: 30, end: 210 },
    ],
  );
  assert.equal(model.rowPositions({ ...area, rowCount: 2 }).rows, 2);
});

test('plants spread over a stretch at their spacing on the grid, centred; none on a stretch too short', todo, () => {
  assert.deepEqual(model.spread(25, { start: 30, end: 210 }), { start: 35, end: 210, step: 25, count: 8 });
  assert.deepEqual(model.spread(12.5, { start: 0, end: 30 }), { start: 0, end: 30, step: 15, count: 3 });
  assert.equal(model.spread(25, { start: 30, end: 25 }).count, 0);
});

test('one crop is laid out as one spread over the rows, with the same value as before', todo, () => {
  const positions = model.rowPositions(area);
  const plants = model.spread(area.plantSpacingCm, positions.planted);
  const layout = model.balancedAreaLayout(area);
  assert.deepEqual(
    [
      layout.alongWidth,
      layout.alongStart,
      layout.alongEnd,
      layout.columns,
      layout.plantStep,
      layout.rows,
      layout.rowStep,
    ],
    [
      positions.frame.alongWidth,
      plants.start,
      plants.end,
      plants.count,
      plants.step,
      positions.rows,
      positions.rowStep,
    ],
  );
});

test('the rows of a mixed pattern carry only what its crops make of them', todo, () => {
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
