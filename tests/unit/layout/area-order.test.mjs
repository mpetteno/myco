/*
 * The number of an area follows the drawing: from the left of a wide bed and from the top of a long one.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { areaNumberList, areaNumbers, bedInPlace, planInPlace } = await loadModule(
  'src/domain/layout/areaOrder.ts',
  'area-order',
);

after(cleanupModules);

const at = (id, xCm, yCm) => rows({ id, xCm, yCm });
const ids = ({ areas }) => areas.map((area) => area.id);
const wide = { widthCm: 400, lengthCm: 100 };
const long = { widthCm: 100, lengthCm: 400 };

test('a wide bed counts from the left, then from the top', () => {
  const plan = areaPlan(at('last', 200, 0), at('below', 100, 60), at('above', 100, 0), at('first', 0, 40));
  assert.deepEqual(ids(planInPlace(plan, wide)), ['first', 'above', 'below', 'last']);
  assert.deepEqual(ids(plan), ['last', 'below', 'above', 'first'], 'the plan given stays as it is');
});

test('a bed longer than wide counts from the top, then from the left', () => {
  const plan = areaPlan(at('last', 0, 200), at('right', 50, 100), at('left', 0, 100), at('first', 40, 0));
  assert.deepEqual(ids(planInPlace(plan, long)), ['first', 'left', 'right', 'last']);
});

test('a plan or a bed already in order is the same object', () => {
  const plan = areaPlan(at('first', 0, 0), at('second', 100, 0));
  assert.equal(planInPlace(plan, wide), plan);
  const bed = { id: 'bed', name: 'Bed', xCm: 0, yCm: 0, ...wide, areaPlan: plan };
  assert.equal(bedInPlace(bed), bed);
  const { areaPlan: _none, ...bare } = bed;
  assert.equal(bedInPlace(bare), bare);
});

test('several areas are named by their numbers, those in a row by the first and the last', () => {
  const bed = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.equal(areaNumbers(bed, ['b']), '2');
  assert.equal(areaNumbers(bed, ['f', 'c', 'b', 'd']), '2–4, 6');
  assert.equal(areaNumbers(bed, ['a', 'c']), '1, 3');
  assert.equal(areaNumbers(bed, ['a', 'gone']), undefined);
  assert.equal(areaNumbers(bed, []), undefined);
});

test('outside a title the numbers of areas are a list in the language of the person, lowest first', () => {
  assert.equal(areaNumberList([3], 'en'), '3');
  assert.equal(areaNumberList([3, 1], 'en'), '1 and 3');
  assert.equal(areaNumberList([2, 3, 1], 'en'), '1, 2, and 3');
  assert.equal(areaNumberList([2, 3, 1], 'it'), '1, 2 e 3');
  assert.equal(areaNumberList([10, 9], 'it'), '9 e 10');
  assert.equal(areaNumberList([], 'en'), '');
});
