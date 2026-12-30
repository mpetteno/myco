/*
 * What the React Compiler keeps between renders of a recorded bed: laying out a bed's plants
 * runs over every plant (about 18 ms for 20,000), so the plants an outcome can pick are kept while the
 * bed and the area stay the same. The file is compiled and the cache check in front of the call
 * is read (support/kept-on.mjs). The bed's planting is kept by previewPlan itself for the plan
 * object (unit/layout/plan-preview.test.mjs).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keptOn } from '../../support/kept-on.mjs';

test('an outcome keeps the plants it can pick while the bed and the area stay the same', () => {
  assert.deepEqual(keptOn('src/features/actual-state/hooks/usePlantOutcome.ts', 'outcomePlants'), [
    ['bed', 'state.area'],
  ]);
});
