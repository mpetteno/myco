/*
 * The position picker's drawing: every plant has a spot of a fingertip that no other plant's
 * spot covers, whatever the spacing, and the arrow keys go to the plant a person would expect.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { pickerDrawing, placeInDrawing, plantAtKey, SPOT_PX } = await loadModule(
  'src/features/planning/utils/pickerDrawing.ts',
  'picker-drawing',
);

after(cleanupModules);

const plant = (rowIndex, column, xCm, yCm) => ({ positionId: `${rowIndex}:0:${column}`, rowIndex, xCm, yCm, crop: {} });

// Rows of `count` plants; `shift` moves every other row along.
const rows = ({ rows: many, count, plantCm, rowCm, shift = 0, down = false }) =>
  Array.from({ length: many }, (_, row) =>
    Array.from({ length: count }, (__, column) => {
      const along = 100 + column * plantCm + (row % 2) * shift;
      const across = 100 + row * rowCm;
      return down ? plant(row, column, across, along) : plant(row, column, along, across);
    }),
  ).flat();

function leastDistance(points, rowDirection) {
  const drawing = pickerDrawing(points, rowDirection);
  const spots = points.map((point) => {
    const { left, top } = placeInDrawing(point, drawing);
    return [left * drawing.widthPx, top * drawing.heightPx];
  });
  let least = Infinity;
  for (const [index, a] of spots.entries())
    for (const b of spots.slice(index + 1))
      least = Math.min(least, Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])));
  return least;
}

for (const [name, layout] of Object.entries({
  'tomatoes 40 cm apart': { rows: 2, count: 3, plantCm: 40, rowCm: 60 },
  'lettuces 5 cm apart': { rows: 4, count: 35, plantCm: 5, rowCm: 30 },
  'rows that are staggered': { rows: 3, count: 5, plantCm: 25, rowCm: 30, shift: 12.5 },
  'rows down the bed': { rows: 3, count: 5, plantCm: 20, rowCm: 35, down: true },
  'one row': { rows: 1, count: 4, plantCm: 30, rowCm: 30 },
  'one plant in each row': { rows: 4, count: 1, plantCm: 30, rowCm: 20 },
  'one plant in each row down the bed': { rows: 4, count: 1, plantCm: 30, rowCm: 20, down: true },
}))
  test(`no spot covers another: ${name}`, () => {
    assert.ok(
      leastDistance(rows(layout), layout.down ? 'length' : 'width') >= SPOT_PX - 0.01,
      `${leastDistance(rows(layout), layout.down ? 'length' : 'width')} px`,
    );
  });

test('rows a little out of step do not stretch the drawing', () => {
  const points = [...rows({ rows: 1, count: 4, plantCm: 30, rowCm: 40 }), plant(1, 0, 101, 140), plant(1, 1, 131, 140)];
  assert.ok(pickerDrawing(points, 'width').widthPx <= 3.1 * SPOT_PX);
});

test('a single plant is in the middle', () => {
  const alone = plant(0, 0, 10, 10);
  assert.deepEqual(placeInDrawing(alone, pickerDrawing([alone], 'width')), { left: 0.5, top: 0.5 });
});

test('the arrows follow the rows, also when they run down the bed', () => {
  const across = rows({ rows: 2, count: 3, plantCm: 25, rowCm: 30, shift: 12 });
  const go = (points, from, key, rowDirection = 'width') =>
    plantAtKey(
      points,
      points.find((point) => point.positionId === from),
      key,
      rowDirection,
    );
  assert.equal(go(across, '0:0:0', 'ArrowRight'), '0:0:1');
  assert.equal(go(across, '0:0:1', 'ArrowDown'), '1:0:1');
  assert.equal(go(across, '1:0:2', 'ArrowUp'), '0:0:2');
  assert.equal(go(across, '0:0:2', 'ArrowRight'), undefined);
  assert.equal(go(across, '0:0:0', 'ArrowUp'), undefined);
  assert.equal(go(across, '1:0:1', 'Home'), '1:0:0');
  assert.equal(go(across, '1:0:1', 'End'), '1:0:2');
  assert.equal(go(across, '1:0:1', 'a'), undefined);
  const down = rows({ rows: 2, count: 3, plantCm: 25, rowCm: 30, down: true });
  assert.equal(go(down, '0:0:0', 'ArrowDown', 'length'), '0:0:1');
  assert.equal(go(down, '0:0:1', 'ArrowRight', 'length'), '1:0:1');
  assert.equal(go(down, '1:0:1', 'ArrowLeft', 'length'), '0:0:1');
});

// One plant left in each row across the bed: the first, the last and the first again.
const sparse = [plant(0, 0, 10, 20), plant(1, 3, 100, 50), plant(2, 0, 10, 80)];

test('no spot covers another when a row has one plant left', () => {
  assert.ok(leastDistance(sparse, 'width') >= SPOT_PX - 0.01, `${leastDistance(sparse, 'width')} px`);
});

test('the arrows reach every plant when a row has one plant left', () => {
  assert.equal(plantAtKey(sparse, sparse[0], 'ArrowDown', 'width'), '1:0:3');
  assert.equal(plantAtKey(sparse, sparse[1], 'ArrowDown', 'width'), '2:0:0');
  assert.equal(plantAtKey(sparse, sparse[2], 'ArrowUp', 'width'), '1:0:3');
});
