/*
 * The full work calendar over several gardens: the scope's work and names, what it reads and
 * when, and what it says when a read fails.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { queries } from '../../support/ui/dom.mjs';
import {
  agendaText,
  alerts,
  chooseScope,
  gardenChoices,
  openCalendar,
  openTwoGardens,
  other,
  settle,
} from '../../support/ui/work-calendar.mjs';
import { act, click, clickBack, emulatePhone, f, garden, visible } from '../../support/ui/workspace.mjs';

test("the full calendar shows this garden's work, then every garden's with its name, then the chosen gardens'", async (t) => {
  await openTwoGardens(t);
  assert.match(agendaText(), /Water here/);
  assert.doesNotMatch(agendaText(), /Water there/);
  await chooseScope('all');
  assert.match(agendaText(), /Water here/);
  assert.match(agendaText(), /Water there/);
  assert.match(agendaText(), /Other garden · Bed one/);
  await chooseScope('selected');
  const [current, chosen] = gardenChoices();
  await act(async () => chosen.click());
  await act(async () => current.click());
  await settle();
  assert.doesNotMatch(agendaText(), /Water here/);
  assert.match(agendaText(), /Water there/);
  const beds = [...visible('#work-bed')[0].options].map((option) => option.value);
  assert.ok(beds.includes(`${other.id}:${garden.beds[0].id}`), beds.join(', '));
  assert.ok(!beds.includes(`${garden.id}:${garden.beds[0].id}`), beds.join(', '));
});

test('the full calendar shown again within a minute reads nothing, and later keeps its work on screen while it reads', async (t) => {
  await openTwoGardens(t);
  const reads = f().workReads;
  await click('Seasonal guidance');
  await click('Activities');
  await settle();
  assert.equal(f().workReads, reads, 'shown again within a minute, nothing is read');
  assert.match(agendaText(), /Water here/);
  await click('Seasonal guidance');
  t.mock.timers.tick(2 * 60 * 1000);
  let release;
  f().timelineLoad = () => new Promise((resolve) => (release = resolve));
  await click('Activities');
  await settle();
  assert.ok(f().workReads > reads, 'older than a minute, it is read again');
  assert.match(agendaText(), /Water here/, 'what was read stays while it is read again');
  release();
  await settle();
  assert.match(agendaText(), /Water here/);
});

test('a Refresh of the full calendar that fails says so over the work it keeps, and one that reads takes the words away', async (t) => {
  await openTwoGardens(t);
  f().timelineLoad = async () => {
    throw Error('offline');
  };
  await click('Refresh calendar');
  await settle();
  assert.match(alerts(), /Could not connect/);
  assert.match(agendaText(), /Water here/, 'the work read before stays');
  delete f().timelineLoad;
  await click('Refresh calendar');
  await settle();
  assert.equal(alerts(), '');
});

test("a read of the full calendar's work that the store makes on its own and that fails says nothing over it", async (t) => {
  await openTwoGardens(t);
  f().timelineLoad = async () => {
    throw Error('offline');
  };
  await act(async () =>
    queries()
      .refetchQueries({ queryKey: ['garden'], type: 'active' })
      .catch(() => {}),
  );
  await settle();
  assert.equal(alerts(), '');
  assert.match(agendaText(), /Water here/);
});

test('a chosen garden that is gone says so after a Refresh', async (t) => {
  await openTwoGardens(t);
  await chooseScope('selected');
  const [, chosen] = gardenChoices();
  await act(async () => chosen.click());
  await settle();
  f().gardens = [garden];
  await click('Refresh calendar');
  await settle();
  assert.match(alerts(), /A selected garden is no longer available\. Refresh your garden selection\./);
});

test('the calendar tab and its list are both called Activities', async (t) => {
  await openTwoGardens(t);
  const tab = visible('button[aria-pressed="true"]').map((button) => button.textContent);
  assert.ok(tab.includes('Activities'), tab.join(', '));
  assert.ok(visible('h2').some((heading) => heading.textContent === 'Activities'));
});

test('the full calendar opens on the month of the day it is opened from, with its filters', async (t) => {
  await openTwoGardens(t);
  const month = () => visible('section[aria-label="Month calendar"] h2')[0].textContent;
  await chooseScope('all');
  await click('Previous work month');
  await click('Previous work month');
  assert.equal(month(), 'October 2026');
  // A look at the other view is no new opening.
  await click('Seasonal guidance');
  await click('Activities');
  assert.equal(month(), 'October 2026');
  await clickBack('Back to garden');
  await openCalendar();
  assert.equal(month(), 'December 2026');
  assert.equal(visible('#work-gardens')[0].value, 'all', 'the filters stay');
});

test('on a phone the days of the month are pressed, and the calendar lists the work of the day pressed', async (t) => {
  t.after(emulatePhone());
  await openTwoGardens(t);
  const dayOf = (date) =>
    visible('section[aria-label="Month calendar"] button').find((item) =>
      item.getAttribute('aria-label')?.startsWith(date),
    );
  await act(async () => dayOf('Dec 11, 2026').click());
  await settle();
  assert.equal(dayOf('Dec 11, 2026').getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(agendaText(), /Water here/);
  await act(async () => dayOf('Dec 10, 2026').click());
  await settle();
  assert.equal(dayOf('Dec 10, 2026').getAttribute('aria-pressed'), 'true');
  assert.match(agendaText(), /Water here/);
});
