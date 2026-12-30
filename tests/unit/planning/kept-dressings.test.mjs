/*
 * What the React Compiler keeps between renders of the plan's base dressing: what the ground held
 * before reads every activity and every record of the garden for each day a row is planned on, so
 * it is kept while the garden's work, its records and those days stay the same, whatever else is
 * typed in the plan, with no memo written by hand. The file is compiled and the cache check in
 * front of the call is read (support/kept-on.mjs).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keptOn } from '../../support/kept-on.mjs';

test('the ground’s history is kept while the work, the records and the days of the rows stay the same', () => {
  const path = 'src/features/planning/hooks/useDressingHistory.ts';
  assert.deepEqual(keptOn(path, 'historiesOn'), [['activities', 'days', 'past.records']]);
});
