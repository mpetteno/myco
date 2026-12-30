/*
 * A text the app writes itself, cut to the length its field keeps.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { cutToLength } = await loadModule('src/domain/fieldLimits.ts', 'field-limits');
after(cleanupModules);

test('a text as long as its field keeps, or shorter, stays as it is', () => {
  assert.equal(cutToLength('Straw', 5), 'Straw');
  assert.equal(cutToLength('Straw', 100), 'Straw');
  assert.equal(cutToLength('', 5), '');
});

test('a longer text is cut to the length, its last character an ellipsis', () => {
  assert.equal(cutToLength('Straw and hay', 6), 'Straw…');
  assert.equal(cutToLength('x'.repeat(600), 500).length, 500);
  assert.equal(cutToLength('x'.repeat(600), 500).at(-1), '…');
});
