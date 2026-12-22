/*
 * Telling a value of a list from any other value: how text from a select, an address or a
 * saved row becomes one of the app's own values without a cast.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

after(cleanupModules);

test('a value of the list is told from any other', async () => {
  const { isOneOf } = await loadModule('src/shared/types/isOneOf.ts', 'is-one-of');
  const units = ['g', 'kg'];
  assert.equal(isOneOf(units, 'kg'), true);
  assert.equal(isOneOf(units, 'lb'), false);
  assert.equal(isOneOf(units, ''), false);
  // Not text at all: a saved row or an address can hold anything.
  assert.equal(isOneOf(units, undefined), false);
  assert.equal(isOneOf(units, null), false);
  assert.equal(isOneOf(units, 0), false);
  assert.equal(isOneOf(['', 'pest'], ''), true, 'an empty choice is a value when the list names it');
});

test("a select's choice is one of the list, or '' for its any option and for text the list does not name", async () => {
  const { oneOfOrAny } = await loadModule('src/shared/types/isOneOf.ts', 'one-of-or-any');
  const statuses = ['planned', 'overdue'];
  assert.equal(oneOfOrAny(statuses, 'overdue'), 'overdue');
  assert.equal(oneOfOrAny(statuses, ''), '');
  assert.equal(oneOfOrAny(statuses, 'lost'), '');
});
