/*
 * What the planner's calendars draw and the legend under each: the kinds of work, the days the
 * advice gives and the moon.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  activityRow,
  assignTransplant,
  choosePlanDate,
  click,
  draftCalendar,
  editDraft,
  manualPlan,
  open,
  planCalendar,
  planCards,
  planRows,
  transplantReadinessFixture,
  withManualSowing,
} from '../../support/ui/workspace.mjs';

const legend = (calendar) => calendar.querySelector('[data-calendar-legend]')?.textContent ?? '';

test('every calendar of the planner explains its marks', { todo: 'red: no legend' }, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  const transplant = planCards('Transplant')[0];
  await assignTransplant(transplant, '2026-04-25');

  assert.match(legend(draftCalendar()), /Seedbed sowing/);
  assert.match(legend(draftCalendar()), /Transplant/);
  const days = legend(planCalendar(transplant));
  for (const word of ['Possible days', '○ Draft', '● Scheduled', '✓ Completed', '– Cancelled'])
    assert.ok(days.includes(word), `${word} in ${days}`);
  assert.match(legend(planCalendar(activityRow('Seedbed sowing'))), /Possible days.*Suggested days/s);
});

test('the moon is drawn as pictures nobody reads the wrong way round', { todo: 'red: ○ ●' }, async () => {
  await open();
  await editDraft();
  await manualPlan();
  const words = legend(planCalendar(planRows()[0]));
  for (const symbol of ['🌑', '🌓', '🌕', '🌗']) assert.ok(words.includes(symbol), `${symbol} in ${words}`);
});
