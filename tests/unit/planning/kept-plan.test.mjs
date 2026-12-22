/*
 * What the React Compiler keeps between renders of the plan: the garden with the seedbed's
 * changes, and the saved links it reads, are kept while the saved garden and the changes stay the
 * same, with no memo written by hand. The file is compiled and the cache check in front of the
 * call is read (support/kept-on.mjs).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keptOn } from '../../support/kept-on.mjs';

const keptGarden = { todo: 'red: the plan’s garden kept by the compiler alone (Stage 6zm)' };

test('the plan keeps its garden while the saved garden and the seedbed’s changes stay the same', keptGarden, () => {
  const path = 'src/features/planning/hooks/usePlanModel.ts';
  assert.deepEqual(keptOn(path, 'gardenWithSeedbedChanges'), [['seedbedChanges', 'source.garden']]);
  assert.deepEqual(keptOn(path, 'seedbedLinksByKey'), [['seedbedChanges', 'source.garden']]);
});
