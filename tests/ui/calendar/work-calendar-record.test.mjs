/*
 * Work recorded from its card on the full calendar: which cards have the button, what the dialog
 * saves, and what shows when the work was done elsewhere meanwhile.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  activity as plannedActivity,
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

// Work added while planning, which needs no saved layout to be recorded.
const activity = (...values) => ({ ...plannedActivity(...values), draftActivity: true });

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

test('work that is late or due today has Record done on its card, and work of a later day or done has not', async (t) => {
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
});

test('Record done on a card opens the confirmation over the calendar, and the card says it is done', async (t) => {
  await openWork(t);
  await press(recordDone(/Water late/));
  assert.deepEqual(openDialogs(), ['Record done']);
  assert.ok([...document.querySelectorAll('dialog[open] input')].some((field) => field.value === 'Water late'));
  assert.equal(document.querySelector('dialog[open] input[type="date"]').value, '2026-12-20', 'the day is today');
  await confirmDone();
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().activities.find((item) => item.id === 'late').status, 'completed');
  assert.equal(visible('section[aria-label="Activities agenda"]').length, 1, 'the calendar is still there');
  assert.match(agendaEntry(/Water late/).textContent, /Completed/);
  assert.equal(recordDone(/Water late/), undefined);
  assert.equal(document.activeElement, agendaEntry(/Water late/).querySelector('h3'), 'its title has the focus');
});

test('Record done from a card cancelled leaves the work as it was and the focus on its button', async (t) => {
  await openWork(t);
  await press(recordDone(/Water today/));
  await click('Cancel');
  await settle();
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().activities.find((item) => item.id === 'today').status, 'planned');
  assert.equal(document.activeElement, recordDone(/Water today/));
});

test("Record done on the card of another garden's work records it there", async (t) => {
  await openWork(t);
  await chooseScope('all');
  await press(recordDone(/Water there/));
  await confirmDone();
  assert.equal(f().activities.find((item) => item.id === 'there').status, 'completed');
  assert.match(agendaEntry(/Water there/).textContent, /Completed/);
});

test('Record done on work someone finished meanwhile opens that work instead of asking again', async (t) => {
  await openWork(t);
  const late = f().activities.find((item) => item.id === 'late');
  Object.assign(late, { status: 'completed', completedDate: '2026-12-19', version: 2 });
  await press(recordDone(/Water late/));
  assert.deepEqual(openDialogs(), []);
  assert.equal(visible('section[aria-label="Activities agenda"]').length, 0, 'the work is shown over the calendar');
  assert.ok(visible('[data-workspace-screen="calendar"]')[0].textContent.includes('Water late'));
});

test('Record done that cannot read the work says so on the calendar', async (t) => {
  await openWork(t);
  f().activityLoad = async () => {
    throw Error('offline');
  };
  await press(recordDone(/Water late/));
  assert.deepEqual(openDialogs(), []);
  assert.match(alerts(), /Could not connect/);
  assert.match(agendaText(), /Water late/);
});

test('on a phone, Record done on a card records it too', async (t) => {
  t.after(emulatePhone());
  await openWork(t);
  await press(recordDone(/Water late/));
  assert.deepEqual(openDialogs(), ['Record done']);
  await change(document.querySelector('dialog[open] input[type="date"]'), '2026-12-18');
  await confirmDone();
  const saved = f().activities.find((item) => item.id === 'late');
  assert.deepEqual([saved.status, saved.completedDate], ['completed', '2026-12-18']);
});

test('the button pressed keeps the focus while the work is read, and a second press opens nothing more', async (t) => {
  await openWork(t);
  let answer;
  let reads = 0;
  f().activityLoad = () => {
    reads++;
    return new Promise((resolve) => (answer = resolve));
  };
  await press(recordDone(/Water late/));
  const pressed = recordDone(/Water late/);
  assert.equal(pressed.disabled, false, 'a browser takes the focus from a button switched off');
  assert.equal(pressed.getAttribute('aria-disabled'), 'true');
  await press(recordDone(/Water today/));
  assert.equal(reads, 1);
  await act(async () => answer());
  await settle();
  assert.deepEqual(openDialogs(), ['Record done']);
  assert.equal(recordDone(/Water late/).getAttribute('aria-disabled'), null);
});

test(
  'the focus goes to the title of the activities when the work leaves the days or the status shown',
  { todo: 'red: the focus is lost' },
  async (t) => {
    await openWork(t);
    const agendaTitle = () => visible('section[aria-label="Activities agenda"] h2')[0];
    await act(async () =>
      visible('button[data-month-day]')
        .find((day) => /Dec 10/.test(day.getAttribute('aria-label')))
        .click(),
    );
    await press(recordDone(/Water late/));
    await confirmDone();
    assert.equal(agendaEntry(/Water late/), undefined, 'it is among the work of today now');
    assert.equal(document.activeElement, agendaTitle());
  },
);

test(
  "the focus stays on the card of another garden's work, which is read again after the dialog closes",
  { todo: 'red: the focus is lost' },
  async (t) => {
    await openWork(t);
    await chooseScope('all');
    await press(recordDone(/Water there/));
    await confirmDone();
    assert.equal(document.activeElement, agendaEntry(/Water there/).querySelector('h3'));
  },
);

test(
  'work read late to be recorded opens nothing over Help or in place of a plan opened meanwhile',
  { todo: 'red: the dialog takes their place' },
  async (t) => {
    await openWork(t);
    let answer;
    f().activityLoad = () => new Promise((resolve) => (answer = resolve));
    await press(recordDone(/Water late/));
    await click('Menu');
    await click('Help');
    await act(async () => answer());
    await settle();
    assert.deepEqual(openDialogs(), []);
    await click('Back to previous screen');
    assert.ok(recordDone(/Water late/), 'the card is as it was');

    await press(recordDone(/Water late/));
    await click('Seasonal guidance');
    await settle();
    await act(async () => answer());
    await settle();
    assert.deepEqual(openDialogs(), [], 'nor over the other view of the calendar');
  },
);
