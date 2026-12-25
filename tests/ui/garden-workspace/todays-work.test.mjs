/*
 * Today's work, which the menu opens inside a garden on a computer: the garden's overdue work and
 * the work of today, and an activity chosen there opened over the full calendar. A phone has the
 * Activities tab in its place.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { activity, other, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  button,
  click,
  draft,
  editDraft,
  emulatePhone,
  garden,
  open,
  openDialogs,
  selectedPage,
  visible,
} from '../../support/ui/workspace.mjs';

// A garden on 20 December: one job late, one due today and one of tomorrow, and a late one next door.
async function openGarden(t, values = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({
    garden,
    gardens: [garden, other],
    activities: [
      activity('late', garden.id, 'Water late'),
      { ...activity('today', garden.id, 'Water today'), plannedDate: '2026-12-20' },
      { ...activity('later', garden.id, 'Water tomorrow'), plannedDate: '2026-12-21' },
      activity('there', other.id, 'Water there'),
    ],
    ...values,
  });
  await settle();
}

const panel = () =>
  visible('dialog[open]').find((dialog) => dialog.querySelector('h2')?.textContent === 'Today’s work');

// What the panel lists: each group's title with the titles of its activities.
const listed = () =>
  [...panel().querySelectorAll('section:has(> h3)')].map((group) => [
    group.querySelector('h3').textContent,
    ...[...group.querySelectorAll('li strong')].map((item) => item.textContent),
  ]);

async function openPanel() {
  await click('Menu');
  await click('Today’s work');
  await settle();
}

async function choose(title) {
  const row = [...panel().querySelectorAll('li button')].find((item) => item.textContent.includes(title));
  await act(async () => row.click());
  await settle();
}

test('the menu of a garden lists its overdue work and the work of today, and nothing else', async (t) => {
  await openGarden(t);
  await click('Menu');
  const entries = visible('dialog[open] nav button').map((item) => item.textContent);
  assert.deepEqual(entries.slice(0, 4), ['Gardens', 'Catalogue', 'Calendar', 'Today’s work']);
  await click('Today’s work');
  assert.deepEqual(listed(), [
    ['Overdue', 'Water late'],
    ['Today', 'Water today'],
  ]);
  assert.match(panel().textContent, /Bed one/);
  await click('Close');
  assert.equal(panel(), undefined);
  assert.equal(selectedPage(), 'actualState', 'looking moves nothing');
});

test('an activity chosen in today’s work opens over the full calendar, and Back returns to it', async (t) => {
  await openGarden(t);
  await openPanel();
  await choose('Water late');
  assert.equal(panel(), undefined, 'the list closed');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  assert.ok(button('Record done'), 'the activity is open, with what can be done with it');
  await click('Back to activities calendar');
  await settle();
  assert.match(visible('section[aria-label="Activities agenda"]')[0].textContent, /Water late/);
  // From the calendar, the same list opens the activity where the person is.
  await openPanel();
  await choose('Water today');
  assert.ok(button('Record done'));
  assert.deepEqual(openDialogs(), []);
});

test('an activity chosen from an open draft saves the draft first, as the menu’s Calendar does', async (t) => {
  await openGarden(t, { drafts: [draft()] });
  await editDraft();
  await openPanel();
  await choose('Water today');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  assert.ok(button('Record done'));
});

test('a garden with nothing late and nothing for today says so', async (t) => {
  await openGarden(t, {
    activities: [{ ...activity('later', garden.id, 'Water tomorrow'), plannedDate: '2026-12-21' }],
  });
  await openPanel();
  assert.equal(panel().querySelector('p').textContent, 'Nothing is planned for today and nothing is overdue.');
  assert.deepEqual(listed(), []);
});

test('work that could not be read is not called nothing', async (t) => {
  await openGarden(t, {
    timelineLoad: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  await openPanel();
  assert.equal(panel().querySelector('p').textContent, 'The activities could not be read.');
});

test('a phone, which has the Activities tab, has no such entry', async (t) => {
  t.after(emulatePhone());
  await openGarden(t);
  await click('Menu');
  assert.ok(button('Calendar'));
  assert.equal(button('Today’s work'), undefined);
});
