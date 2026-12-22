/*
 * What the React Compiler keeps between renders of a bed's crop ideas: the ideas are worked out
 * again for each new plan of the bed, so the plan is kept while the bed stays the same, whatever
 * the language of the area choice. The file is compiled and the cache check in front of the call
 * is read (support/kept-on.mjs).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keptOn } from '../../support/kept-on.mjs';

const keptPlan = { todo: 'red: the crop ideas keep the bed’s plan (Stage 6zm)' };

test('the crop ideas keep the bed’s plan while the bed stays the same', keptPlan, () => {
  assert.deepEqual(keptOn('src/features/advice/components/BedCropIdeas.tsx', 'areaPlanFromBed'), [['bed']]);
});
