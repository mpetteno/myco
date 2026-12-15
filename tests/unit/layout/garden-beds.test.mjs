import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/planting-modules.ts', 'garden-beds');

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

test('a bed moved past the left border lands on it', () => {
  assert.deepEqual(model.getBedMovePosition(bed(), { xCm: -20, yCm: 100 }, garden, []), { xCm: 0, yCm: 100 });
});

test('a neighbouring bed closer than the border is the clearance shown', () => {
  const placed = bed({ xCm: 30 });
  const neighbour = bed({ id: 'bed-b', name: 'Bed B', xCm: 0, widthCm: 20 });
  const left = model.getBedClearances(placed, garden, [placed, neighbour]).find((guide) => guide.side === 'left');
  assert.equal(left.kind, 'bed');
  assert.equal(left.target, 'Bed B');
  assert.equal(left.distanceCm, 10);
});

test('15 cm of spare room splits into 5 cm before and 10 cm after', () => {
  assert.equal(model.halfOnGridCm(15), 5);
  assert.equal(model.centredOffsetCm(15), 10);
});

test('two overlapping beds give the overlap message', () => {
  const document = { name: 'Garden', dimensions: garden, beds: [bed(), bed({ id: 'bed-b', xCm: 150 })] };
  assert.match(model.validateGarden(document), /overlap/i);
});

test(
  'a bed name over 100 characters or a bed id over 128 is refused',
  { todo: 'red: bed names and ids have no limit (Stage 2)' },
  () => {
    const check = (values) => model.validateGarden({ name: 'Garden', dimensions: garden, beds: [bed(values)] });
    assert.equal(check({ name: 'n'.repeat(100), id: 'i'.repeat(128) }), null);
    assert.match(check({ name: 'n'.repeat(101) }), /bed/i);
    assert.match(check({ id: 'i'.repeat(129) }), /bed/i);
  },
);

test('a length snaps to the nearest 5 cm, halves upward', () => {
  assert.deepEqual([12, 12.5, 13].map(model.snapToGridCm), [10, 15, 15]);
});
