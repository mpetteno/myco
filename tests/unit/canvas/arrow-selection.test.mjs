/*
 * The thing of a drawing an arrow key selects, which the bed's areas and the garden's beds and
 * composters share.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { arrowIndex } = await loadModule('src/features/canvas/utils/arrowSelection.ts', 'arrow-selection');

after(cleanupModules);

test('Right and Down select the next thing, Left and Up the one before', () => {
  assert.equal(arrowIndex('ArrowRight', 1, 4), 2);
  assert.equal(arrowIndex('ArrowDown', 1, 4), 2);
  assert.equal(arrowIndex('ArrowLeft', 1, 4), 0);
  assert.equal(arrowIndex('ArrowUp', 1, 4), 0);
});

test('an arrow past either end wraps around', () => {
  assert.equal(arrowIndex('ArrowRight', 3, 4), 0);
  assert.equal(arrowIndex('ArrowLeft', 0, 4), 3);
});

test('with nothing selected, Right and Down select the first thing, Left and Up the last', () => {
  assert.equal(arrowIndex('ArrowDown', -1, 4), 0);
  assert.equal(arrowIndex('ArrowUp', -1, 4), 3);
});
