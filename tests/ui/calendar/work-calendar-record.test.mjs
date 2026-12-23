/*
 * Work recorded from its card on the full calendar: which cards have the button, what the dialog
 * saves, and what shows when the work was done elsewhere meanwhile.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  activity,
  agendaEntry,
  agendaText,
  alerts,
  chooseScope,
  openCalendar,
  other,
  settle,
} from '../../support/ui/work-calendar.mjs';
import {
  act,
  change,
  click,
  emulatePhone,
  f,
  garden,
  open,
  openDialogs,
  visible,
} from '../../support/ui/workspace.mjs';

const recordDone = (pattern, label = 'Record done') =>
  [...agendaEntry(pattern).querySelectorAll('button')].find((item) => item.textContent === label);

const press = async (target) => {
  await act(async () => {
    target.focus();
    target.click();
  });
  await settle();
};

// This garden's calendar on 20 December: one job late, one due today and one of tomorrow, and a late one next door.
async function openWork(t, values = {}) {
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
  await openCalendar();
}

async function confirmDone() {
  const box = document.querySelector('dialog[open] form input[type="checkbox"][required]');
  await act(async () => box.click());
  await act(async () => document.querySelector('dialog[open] form').requestSubmit());
  await settle();
}

const red = { todo: 'red: recording takes two screens' };

test(
  'work that is late or due today has Record done on its card, and work of a later day or done has not',
  red,
  async (t) => {
    await openWork(t, {
      activities: [
        activity('late', garden.id, 'Water late'),
        { ...activity('today', garden.id, 'Water today'), plannedDate: '2026-12-20' },
        { ...activity('later', garden.id, 'Water tomorrow'), plannedDate: '2026-12-21' },
        { ...activity('done', garden.id, 'Water done'), status: 'completed', completedDate: '2026-12-11' },
      ],
    });
    assert.ok(recordDone(/Water late/));
    assert.ok(recordDone(/Water today/));
    assert.equal(recordDone(/Water tomorrow/), undefined);
    assert.equal(recordDone(/Water done/), undefined);
    assert.ok(recordDone(/Water tomorrow/, 'Open activity'), 'every card still opens its work');
  },
);

test('Record done on a card opens the confirmation over the calendar, and the card says it is done', red, async (t) => {
  await openWork(t);
  await press(recordDone(/Water late/));
  assert.deepEqual(openDialogs(), ['Record done']);
  assert.match(document.querySelector('dialog[open]').textContent, /Water late/);
  assert.equal(document.querySelector('dialog[open] input[type="date"]').value, '2026-12-20', 'the day is today');
  await confirmDone();
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().activities.find((item) => item.id === 'late').status, 'completed');
  assert.equal(visible('section[aria-label="Activities agenda"]').length, 1, 'the calendar is still there');
  assert.match(agendaEntry(/Water late/).textContent, /Completed/);
  assert.equal(recordDone(/Water late/), undefined);
  assert.ok(agendaEntry(/Water late/).contains(document.activeElement), 'the focus stays on the card');
});

test('Record done from a card cancelled leaves the work as it was and the focus on its button', red, async (t) => {
  await openWork(t);
  await press(recordDone(/Water today/));
  await click('Cancel');
  await settle();
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().activities.find((item) => item.id === 'today').status, 'planned');
  assert.equal(document.activeElement, recordDone(/Water today/));
});

test("Record done on the card of another garden's work records it there", red, async (t) => {
  await openWork(t);
  await chooseScope('all');
  await press(recordDone(/Water there/));
  await confirmDone();
  assert.equal(f().activities.find((item) => item.id === 'there').status, 'completed');
  assert.match(agendaEntry(/Water there/).textContent, /Completed/);
});

test('Record done on work someone finished meanwhile opens that work instead of asking again', red, async (t) => {
  await openWork(t);
  const late = f().activities.find((item) => item.id === 'late');
  Object.assign(late, { status: 'completed', completedDate: '2026-12-19', version: 2 });
  await press(recordDone(/Water late/));
  assert.deepEqual(openDialogs(), []);
  assert.equal(visible('section[aria-label="Activities agenda"]').length, 0, 'the work is shown over the calendar');
  assert.ok(visible('[data-workspace-screen="calendar"]')[0].textContent.includes('Water late'));
});

test('Record done that cannot read the work says so on the calendar', red, async (t) => {
  await openWork(t);
  f().activityLoad = async () => {
    throw Error('offline');
  };
  await press(recordDone(/Water late/));
  assert.deepEqual(openDialogs(), []);
  assert.match(alerts(), /Could not connect/);
  assert.match(agendaText(), /Water late/);
});

test('on a phone, Record done on a card records it too', red, async (t) => {
  t.after(emulatePhone());
  await openWork(t);
  await press(recordDone(/Water late/));
  assert.deepEqual(openDialogs(), ['Record done']);
  await change(document.querySelector('dialog[open] input[type="date"]'), '2026-12-18');
  await confirmDone();
  const saved = f().activities.find((item) => item.id === 'late');
  assert.deepEqual([saved.status, saved.completedDate], ['completed', '2026-12-18']);
});
