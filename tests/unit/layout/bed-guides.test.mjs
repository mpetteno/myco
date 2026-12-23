import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const guides = await loadModule('tests/unit/layout/bed-guides-modules.ts', 'bed-guides');

after(cleanupModules);

const garden = { widthCm: 500, lengthCm: 400 };

const bed = (values = {}) => ({
  id: 'bed-a',
  name: 'Bed A',
  xCm: 100,
  yCm: 100,
  widthCm: 100,
  lengthCm: 200,
  ...values,
});

const side = (list, name) => list.find((guide) => guide.side === name);

test('two beds 50 cm apart give a 50 cm distance drawn at the middle of the stretch they share', () => {
  const placed = bed();
  const neighbour = bed({ id: 'bed-b', name: 'Bed B', xCm: 250, yCm: 200, lengthCm: 150 });
  const right = side(guides.bedClearances(placed, garden, [placed, neighbour]), 'right');
  assert.deepEqual(right, {
    side: 'right',
    kind: 'bed',
    distanceCm: 50,
    start: { xCm: 200, yCm: 250 },
    end: { xCm: 250, yCm: 250 },
  });
});

test('a bed that does not face a side leaves the border as that side’s distance', () => {
  const placed = bed();
  const below = bed({ id: 'bed-b', name: 'Bed B', xCm: 300, yCm: 320, lengthCm: 50 });
  assert.equal(side(guides.bedClearances(placed, garden, [placed, below]), 'right').kind, 'border');
});

test('a bed in the corner is 0 cm from the two borders it touches', () => {
  const corner = bed({ xCm: 0, yCm: 0 });
  const list = guides.bedClearances(corner, garden, [corner]);
  assert.deepEqual(
    ['left', 'top'].map((name) => side(list, name).distanceCm),
    [0, 0],
  );
});

test('a bed whose left edge meets another bed’s right edge is aligned there', () => {
  const placed = bed({ xCm: 250 });
  const other = bed({ id: 'bed-b', xCm: 150, yCm: 0, lengthCm: 50 });
  assert.ok(
    guides
      .bedAlignments(placed, garden, [placed, other])
      .some((line) => line.axis === 'vertical' && line.positionCm === 250),
  );
});

test('a bed centred on the garden is aligned on its centre lines', () => {
  const centred = bed({ xCm: 200, yCm: 100 });
  assert.deepEqual(guides.bedAlignments(centred, garden, [centred]), [
    { axis: 'vertical', positionCm: 250 },
    { axis: 'horizontal', positionCm: 200 },
  ]);
});

test('a bed off the border and every centre has no alignment', () => {
  const loose = bed({ xCm: 105, yCm: 95 });
  assert.deepEqual(guides.bedAlignments(loose, garden, [loose]), []);
});

test(
  'a side that touches the border or another bed has no distance to draw',
  { todo: 'red: 0 cm covers the size of the bed' },
  () => {
    const corner = { id: 'corner', name: 'Corner', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };
    const beside = { ...corner, id: 'beside', xCm: 100 };
    const list = guides.bedClearances(corner, { widthCm: 500, lengthCm: 500 }, [corner, beside]);
    assert.deepEqual(
      list.map(({ side, distanceCm }) => [side, distanceCm]),
      [['bottom', 400]],
    );
  },
);
