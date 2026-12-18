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

// What Actual state shows on today's garden: its heading and every button it offers.
async function todaysGarden() {
  await calendar();
  await click('Today');
  return {
    heading: visible('[data-page-header] h1').map((item) => item.textContent),
    buttons: visible('button').map((item) => item.textContent.trim()),
  };
}

async function openAt(t, now) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  await open({ historyEvents: [record('existing', '2026-01-01'), ahead] });
}

// What a garden shows for today, however it got there: the new day's record, current, with its actions.
function assertTodaysGarden(shown) {
  assert.deepEqual(shown.heading, ['GardenCurrent state · 2026-12-11']);
  assert.ok(shown.buttons.includes('Correct record'), shown.buttons.join(', '));
  assert.ok(shown.buttons.includes('11●'), 'the calendar marks the new day');
}

test('a garden left open across midnight shows today as one opened after midnight does', async (t) => {
  await openAt(t, BEFORE_MIDNIGHT);
  assert.deepEqual(
    visible('[data-page-header] h1').map((item) => item.textContent),
    ['GardenCurrent state · 2026-12-10'],
  );
  await act(async () => t.mock.timers.tick(31_000));
  assertTodaysGarden(await todaysGarden());
});

test('a garden opened after midnight shows today', async (t) => {
  await openAt(t, AFTER_MIDNIGHT);
  assertTodaysGarden(await todaysGarden());
});

test('past midnight, the day the workspace opened on says it is recorded, not current', async (t) => {
  await openAt(t, BEFORE_MIDNIGHT);
  await act(async () => t.mock.timers.tick(31_000));
  assert.deepEqual(
    visible('[data-page-header] h1').map((item) => item.textContent),
    ['GardenRecorded state · 2026-12-10'],
  );
});
