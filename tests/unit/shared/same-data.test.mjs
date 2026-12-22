/*
 * Comparing plain data by what it holds: how the planner tells an edited row from the saved one,
 * and the workspace a changed document from the stored one.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { sameData } = await loadModule('src/shared/types/sameData.ts', 'same-data');
after(cleanupModules);

test('objects hold the same data whatever the order of their fields, and a field left undefined is missing', () => {
  assert.equal(sameData({ a: 1, b: [1, { c: 'x' }] }, { b: [1, { c: 'x' }], a: 1 }), true);
  assert.equal(sameData({ a: 1, note: undefined }, { a: 1 }), true);
  assert.equal(sameData({ a: 1 }, { a: 1, note: undefined }), true);
  assert.equal(sameData({ a: 1, note: undefined }, { a: 1, other: 2 }), false);
  assert.equal(sameData({ a: 1 }, { a: 2 }), false);
  assert.equal(sameData({ a: null }, { a: undefined }), false);
});

test('lists are compared item by item, in order, and are not objects', () => {
  assert.equal(sameData([1, 2], [1, 2]), true);
  assert.equal(sameData([1, 2], [2, 1]), false);
  assert.equal(sameData([1], [1, 1]), false);
  assert.equal(sameData([], {}), false);
  assert.equal(sameData({}, []), false);
  assert.equal(sameData('1', 1), false);
  assert.equal(sameData(null, {}), false);
});
