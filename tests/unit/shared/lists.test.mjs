/*
 * A list as a person reads it: with "and" before the last item in their language, or side by
 * side as amounts are.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { formatList } = await loadModule('src/shared/i18n/lists.ts', 'lists');
after(cleanupModules);

test('a list ends with "and" before its last item, in English', () => {
  assert.equal(formatList(['Straw', 'Hay', 'Leaves'], 'en'), 'Straw, Hay, and Leaves');
  assert.equal(formatList(['Straw', 'Hay'], 'en'), 'Straw and Hay');
});

test('a list ends with "e" before its last item, in Italian', () => {
  assert.equal(formatList(['Paglia', 'Fieno', 'Foglie'], 'it'), 'Paglia, Fieno e Foglie');
  assert.equal(formatList(['Paglia', 'Fieno'], 'it'), 'Paglia e Fieno');
});

test('one item is written as it is', () => {
  assert.equal(formatList(['Straw'], 'en'), 'Straw');
});

test('no item gives an empty text', () => {
  assert.equal(formatList([], 'en'), '');
});

test('items side by side are parted by commas alone, in English', () => {
  assert.equal(formatList(['Straw', 'Hay', 'Leaves'], 'en', 'unit'), 'Straw, Hay, Leaves');
});

test('a list is made of anything that gives its items one by one', () => {
  assert.equal(formatList(new Set(['Straw', 'Hay', 'Straw']), 'en'), 'Straw and Hay');
  assert.equal(formatList(new Map([['a', 'Straw']]).values(), 'en'), 'Straw');
});

test('a language asked again, and another style, each give their own list', () => {
  assert.equal(formatList(['1', '2', '3'], 'it'), '1, 2 e 3');
  assert.equal(formatList(['1', '2', '3'], 'en'), '1, 2, and 3');
  assert.equal(formatList(['1', '2', '3'], 'en', 'unit'), '1, 2, 3');
  assert.equal(formatList(['1', '2', '3'], 'it'), '1, 2 e 3');
});
