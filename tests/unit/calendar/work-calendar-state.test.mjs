/*
 * The work calendar's state: the month in the grid, the agenda's range (a day, the month or all
 * dates) and the filters, changed through one reducer of named events.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

after(cleanupModules);

// The reducer's module, built by the tests that use it.
const calendarState = () => loadModule('src/features/calendar/utils/workCalendarState.ts', 'work-calendar-state');

const thisGarden = { scope: 'current', selectedGardenIds: ['garden'], bedKey: '', status: '', activity: '' };

// An event of the filter sheet's draft (shared/ui/filterDraft.ts), as the calendar takes it.
const filters = (sheet) => ({ type: 'filters', sheet });

test('the calendar opens on the month of its first day, with all dates and this garden', async () => {
  const { initialWorkCalendar } = await calendarState();
  assert.deepEqual(initialWorkCalendar('garden', '2026-11-03'), {
    month: '2026-11',
    range: { kind: 'all' },
    filters: thisGarden,
  });
});

test('a month, a day, the whole month and all dates each set the range, and a day sets its month', async () => {
  const { initialWorkCalendar, workCalendarReducer: reduce } = await calendarState();
  const start = initialWorkCalendar('garden', '2026-11-03');
  const month = reduce(start, { type: 'monthShown', month: '2026-12' });
  assert.deepEqual([month.month, month.range], ['2026-12', { kind: 'month' }]);
  const day = reduce(month, { type: 'dayShown', day: '2027-01-04' });
  assert.deepEqual([day.month, day.range], ['2027-01', { kind: 'day', day: '2027-01-04' }]);
  assert.deepEqual(reduce(day, { type: 'wholeMonthShown' }).range, { kind: 'month' });
  assert.deepEqual(reduce(day, { type: 'allDatesShown' }).range, { kind: 'all' });
  assert.equal(reduce(day, { type: 'allDatesShown' }).month, '2027-01');
});

test('choosing overdue work opens all dates unless a day is shown', async () => {
  const { initialWorkCalendar, workCalendarReducer: reduce } = await calendarState();
  const month = reduce(initialWorkCalendar('garden', '2026-11-03'), { type: 'monthShown', month: '2026-12' });
  const overdue = reduce(month, filters({ type: 'changed', change: { status: 'overdue' } }));
  assert.deepEqual([overdue.filters.status, overdue.range], ['overdue', { kind: 'all' }]);
  const day = reduce(month, { type: 'dayShown', day: '2026-12-04' });
  const kept = reduce(day, filters({ type: 'changed', change: { status: 'overdue' } }));
  assert.deepEqual(kept.range, { kind: 'day', day: '2026-12-04' });
  const planned = reduce(month, filters({ type: 'changed', change: { status: 'planned' } }));
  assert.deepEqual(planned.range, { kind: 'month' });
});

test("the phone's draft of the filters changes only the draft, until it is applied, closed or cleared", async () => {
  const { initialWorkCalendar, workCalendarReducer: reduce, activeFilterCount, gardenFilters } = await calendarState();
  const start = reduce(initialWorkCalendar('garden', '2026-11-03'), { type: 'monthShown', month: '2026-11' });
  const drafting = reduce(start, filters({ type: 'started' }));
  assert.deepEqual(drafting.draft, thisGarden);
  const changed = reduce(drafting, filters({ type: 'changed', change: { status: 'overdue', bedKey: 'garden:bed' } }));
  assert.deepEqual([changed.filters, changed.range], [thisGarden, { kind: 'month' }], 'the draft only');
  assert.equal(changed.draft.status, 'overdue');
  const applied = reduce(changed, filters({ type: 'applied' }));
  assert.deepEqual([applied.draft, applied.filters.status, applied.range], [undefined, 'overdue', { kind: 'all' }]);
  assert.equal(activeFilterCount(applied.filters), 2);
  assert.equal(reduce(changed, filters({ type: 'closed' })).draft, undefined);
  assert.deepEqual(reduce(changed, filters({ type: 'closed' })).filters, thisGarden);
  const cleared = reduce(
    reduce(applied, filters({ type: 'started' })),
    filters({ type: 'cleared', empty: gardenFilters('garden') }),
  );
  assert.deepEqual(cleared.draft, thisGarden);
  assert.equal(cleared.filters.status, 'overdue', 'clearing changes the draft only');
});

test('overdue work opens all dates only when it is chosen anew', async () => {
  const { initialWorkCalendar, workCalendarReducer: reduce } = await calendarState();
  const start = reduce(
    initialWorkCalendar('garden', '2026-11-03'),
    filters({ type: 'changed', change: { status: 'overdue' } }),
  );
  const month = reduce(start, { type: 'wholeMonthShown' });
  const bed = reduce(month, filters({ type: 'changed', change: { bedKey: 'garden:bed' } }));
  assert.deepEqual(bed.range, { kind: 'month' }, 'another filter keeps the month');
  const drafted = reduce(reduce(bed, filters({ type: 'started' })), filters({ type: 'applied' }));
  assert.deepEqual(drafted.range, { kind: 'month' }, 'the draft applied with overdue kept keeps the month');
});
