/*
 * What the React Compiler keeps between renders of the full work calendar: the harvest guidance
 * loads its records again when the covered gardens change, so the gardens the filters choose are
 * kept while the list of gardens and the filters stay the same, and not made again when only the
 * state of the list's read changes (support/kept-on.mjs).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keptOn } from '../../support/kept-on.mjs';

const x = { todo: 'red: the full calendar keeps its choice of gardens (Stage 6zj)' };

test('the full calendar keeps the gardens it covers while the list and the filters stay the same', x, () => {
  assert.deepEqual(keptOn('src/features/calendar/hooks/useWorkCalendar.ts', 'gardenChoice'), [
    ['data', 'filters.scope', 'filters.selected', 'garden'],
  ]);
});
