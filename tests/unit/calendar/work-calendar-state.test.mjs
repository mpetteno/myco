/*
 * The work calendar's state: the month in the grid, the agenda's range (a day, the month or all
 * dates) and the filters, changed through one reducer of named events.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

after(cleanupModules);

const red = { todo: 'red: one reducer for the range and the filters (Stage 6zj)' };

// The reducer's module, built by the tests that use it.
const calendarState = () => loadModule('src/features/calendar/utils/workCalendarState.ts', 'work-calendar-state');

const thisGarden = { scope: 'current', selected: ['garden'], bed: '', status: '', activity: '' };

test('the calendar opens on the month of its first day, with all dates and this garden', red, async () => {
  const { initialWorkCalendar } = await calendarState();
  assert.deepEqual(initialWorkCalendar('garden', '2026-11-03'), {
    month: '2026-11',
    range: { kind: 'all' },
    filters: thisGarden,
  });
});

test('a month, a day, the whole month and all dates each set the range, and a day sets its month', red, async () => {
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

test('choosing overdue work opens all dates unless a day is shown', red, async () => {
  const { initialWorkCalendar, workCalendarReducer: reduce } = await calendarState();
  const month = reduce(initialWorkCalendar('garden', '2026-11-03'), { type: 'monthShown', month: '2026-12' });
  const overdue = reduce(month, { type: 'filtersChanged', change: { status: 'overdue' } });
  assert.deepEqual([overdue.filters.status, overdue.range], ['overdue', { kind: 'all' }]);
  const day = reduce(month, { type: 'dayShown', day: '2026-12-04' });
  const kept = reduce(day, { type: 'filtersChanged', change: { status: 'overdue' } });
  assert.deepEqual(kept.range, { kind: 'day', day: '2026-12-04' });
  const planned = reduce(month, { type: 'filtersChanged', change: { status: 'planned' } });
  assert.deepEqual(planned.range, { kind: 'month' });
});

test(
  "the phone's draft of the filters changes only the draft, until it is applied, closed or cleared",
  red,
  async () => {
    const { initialWorkCalendar, workCalendarReducer: reduce, activeFilterCount } = await calendarState();
    const start = reduce(initialWorkCalendar('garden', '2026-11-03'), { type: 'monthShown', month: '2026-11' });
    const drafting = reduce(start, { type: 'draftStarted' });
    assert.deepEqual(drafting.draft, thisGarden);
    const changed = reduce(drafting, { type: 'filtersChanged', change: { status: 'overdue', bed: 'garden:bed' } });
    assert.deepEqual([changed.filters, changed.range], [thisGarden, { kind: 'month' }], 'the draft only');
    assert.equal(changed.draft.status, 'overdue');
    const applied = reduce(changed, { type: 'draftApplied' });
    assert.deepEqual([applied.draft, applied.filters.status, applied.range], [undefined, 'overdue', { kind: 'all' }]);
    assert.equal(activeFilterCount(applied.filters), 2);
    assert.equal(reduce(changed, { type: 'draftClosed' }).draft, undefined);
    assert.equal(reduce(changed, { type: 'draftClosed' }).filters, thisGarden);
    const cleared = reduce(reduce(applied, { type: 'draftStarted' }), { type: 'draftCleared', gardenId: 'garden' });
    assert.deepEqual(cleared.draft, thisGarden);
    assert.equal(cleared.filters.status, 'overdue', 'clearing changes the draft only');
  },
);
