/*
 * One today for the workspace: what a garden left open across midnight shows is what one
 * opened after midnight shows. Everything drawn takes the shared clock's day (`useToday`); a
 * request works the day out when it starts.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, calendar, click, garden, open, record, visible } from '../../support/ui/workspace.mjs';

const BEFORE_MIDNIGHT = new Date(2026, 11, 10, 23, 59, 30);
const AFTER_MIDNIGHT = new Date(2026, 11, 11, 0, 0, 1);

// A record of the new day, as a member a time zone ahead can make before midnight here.
const ahead = { ...record('ahead', '2026-12-11', { ...garden, beds: [{ ...garden.beds[0], xCm: 10 }] }), order: 2 };

// What Actual state shows on today's garden: its heading, the day its calendar marks as today,
// and, with the calendar closed again, every action it offers by the name a person reads.
async function todaysGarden() {
  await calendar();
  await click('Today');
  const markedToday = visible('[aria-current="date"]').map((item) => item.textContent.trim());
  await click('Calendar');
  return {
    heading: visible('[data-page-header] h1').map((item) => item.textContent),
    markedToday,
    actions: visible('button').map((item) => (item.getAttribute('aria-label') || item.textContent).trim()),
  };
}

async function openAt(t, now) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  await open({ records: [record('existing', '2026-01-01'), ahead] });
}

// What a garden shows for today, however it got there: the new day's record, current, with the
// actions that need the latest record on today (a note, a composter).
function assertTodaysGarden(shown) {
  assert.deepEqual(shown.heading, ['GardenCurrent state · Dec 11, 2026']);
  assert.deepEqual(shown.markedToday, ['11●'], 'the calendar marks the new day as today');
  assert.ok(shown.actions.includes('Add note'), shown.actions.join(', '));
  assert.ok(shown.actions.includes('Add composter'), shown.actions.join(', '));
}

// What the garden left open across midnight showed, for the one opened after it to match. The two
// open in tests of their own: the shared clock keeps its timers for the module's lifetime.
let leftOpen;

test('a garden left open across midnight shows today as one opened after midnight does', async (t) => {
  await openAt(t, BEFORE_MIDNIGHT);
  assert.deepEqual(
    visible('[data-page-header] h1').map((item) => item.textContent),
    ['GardenCurrent state · Dec 10, 2026'],
  );
  await act(async () => t.mock.timers.tick(31_000));
  leftOpen = await todaysGarden();
  assertTodaysGarden(leftOpen);
});

test('a garden opened after midnight shows today, with what a garden left open shows', async (t) => {
  await openAt(t, AFTER_MIDNIGHT);
  const shown = await todaysGarden();
  assertTodaysGarden(shown);
  if (leftOpen) assert.deepEqual(shown.actions, leftOpen.actions);
});

test('past midnight, the day the workspace opened on says it is recorded, not current', async (t) => {
  await openAt(t, BEFORE_MIDNIGHT);
  await act(async () => t.mock.timers.tick(31_000));
  assert.deepEqual(
    visible('[data-page-header] h1').map((item) => item.textContent),
    ['GardenRecorded state · Dec 10, 2026'],
  );
});
