/*
 * What the React Compiler keeps between renders of a recorded bed: laying out a bed's plants
 * runs over every plant (about 18 ms for 20,000), so the outcome's picked area is kept while the
 * bed and the area stay the same; the calendar sorts every record of the garden, so its list is
 * kept while the records and the bed stay the same. Each file is compiled and the cache check in front of the call
 * is read (support/kept-on.mjs). The bed's planting is kept by previewPlan itself for the plan
 * object (unit/layout/plan-preview.test.mjs).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keptOn } from '../../support/kept-on.mjs';

test('the outcome keeps the picked area’s plants while the bed and the area stay the same', () => {
  assert.deepEqual(keptOn('src/features/actual-state/hooks/usePlantOutcome.ts', 'outcomeLayout'), [
    ['bed', 'state.area'],
  ]);
});

const sortedRecords = { todo: 'red: the calendar keeps its sorted records (Stage 6zm)' };

test('the calendar keeps its sorted records while the records and the bed stay the same', sortedRecords, () => {
  assert.deepEqual(keptOn('src/features/actual-state/components/GardenCalendar.tsx', 'calendarRecords'), [
    ['bedId', 'events'],
  ]);
});
