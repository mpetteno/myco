/*
 * What a slow answer does to the person who asked: the focus is given back to the button that was
 * off while it waited, and an answer that comes once the person has gone elsewhere opens and moves
 * nothing.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { activity } from '../../support/ui/work-calendar.mjs';
import {
  act,
  button,
  calendar,
  click,
  editDraft,
  f,
  garden,
  move,
  open,
  openDialogs,
  record,
  visible,
} from '../../support/ui/workspace.mjs';

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)));

// Holds the answers of the fixture's gate `name`; what it returns lets them go, with `value` of what was asked for.
function hold(name, value = () => undefined) {
  let answer;
  f()[name] = (asked) => new Promise((resolve) => (answer = () => resolve(value(asked))));
  return async () => {
    delete f()[name];
    assert.ok(answer, `${name} was asked`);
    await act(async () => answer());
    await settle();
  };
}

const holdRecord = () => hold('historyLoad', (id) => structuredClone(f().records.find((item) => item.id === id)));

// A press as a browser makes it: the button takes the focus first.
async function press(target) {
  const element = typeof target === 'string' ? button(target) : target;
  assert.ok(element, `${target} is on the screen`);
  await act(async () => {
    element.focus();
    element.click();
  });
  await settle();
}

const focused = () => {
  const { activeElement } = document;
  return activeElement === document.body
    ? 'nothing'
    : (activeElement.getAttribute('aria-label') ?? activeElement.textContent);
};

const recordDone = () => visible('button').find((item) => item.textContent === 'Record done');

async function openPlanner(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  const water = { ...activity('water', garden.id, 'Water'), draftActivity: true, sourceDraftId: 'draft-a' };
  await open({ activities: [water] });
  await editDraft();
  await click('Plan draft');
}

// A draft whose last edit is still being saved.
async function openSavingDraft() {
  await open();
  await editDraft();
  const release = hold('draftSave');
  await move(75);
  return release;
}

test(
  'Record done of scheduled work gives the focus back to its button',
  { todo: 'red: the button is off while the work is read, and the focus is lost' },
  async (t) => {
    await openPlanner(t);
    const release = hold('activityLoad');
    await press(recordDone());
    await release();
    assert.deepEqual(openDialogs(), ['Record done']);
    await press('Cancel');
    assert.equal(focused(), 'Record done');
  },
);

test(
  'Record done of scheduled work opens nothing over Help',
  { todo: 'red: its dialog opens over Help' },
  async (t) => {
    await openPlanner(t);
    const release = hold('activityLoad');
    await press(recordDone());
    await press('Menu');
    await press('Help');
    await release();
    assert.deepEqual(openDialogs(), []);
  },
);

test(
  'Back to draft while scheduled work is read asks nothing and opens nothing',
  { todo: 'red: the read counts as work to save' },
  async (t) => {
    await openPlanner(t);
    const release = hold('activityLoad');
    await press(recordDone());
    await press('Back to draft');
    assert.deepEqual(openDialogs(), []);
    await release();
    assert.deepEqual(openDialogs(), []);
  },
);

test(
  'Rename draft after a slow save gives the focus back, and opens nothing over Help',
  { todo: 'red: the focus is lost, and the dialog opens over Help' },
  async () => {
    let release = await openSavingDraft();
    await press('Draft actions');
    await press('Rename draft');
    await release();
    assert.deepEqual(openDialogs(), ['Rename draft']);
    await press('Cancel');
    assert.notEqual(focused(), 'nothing');

    release = hold('draftSave');
    await move(100);
    await press('Draft actions');
    await press('Rename draft');
    await press('Menu');
    await press('Help');
    await release();
    assert.deepEqual(openDialogs(), []);
  },
);

test(
  'Calendar chosen while the draft is saved moves nobody out of the catalogue',
  { todo: 'red: the late answer goes to the calendar' },
  async () => {
    const release = await openSavingDraft();
    await press('Menu');
    await press('Calendar');
    await press('Menu');
    await press('Catalogue');
    assert.equal(window.location.pathname, '/catalogue');
    await release();
    assert.equal(window.location.pathname, '/catalogue');
  },
);

test(
  'the calendar of Actual state keeps the focus where it was pressed',
  { todo: 'red: a day, an activity and Today are off while the day is read, and the focus is lost' },
  async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
    await open({
      activities: [activity('water', garden.id, 'Water')],
      records: [record('first', '2026-12-01'), record('second', '2026-12-05')],
    });
    await calendar();
    const day = (label) =>
      visible('button[data-month-day]').find((item) => item.getAttribute('aria-label').startsWith(label));

    let release = holdRecord();
    await press(day('Dec 1,'));
    await release();
    assert.match(focused(), /^Dec 1,/);

    await press(day('Dec 10'));
    await press(visible('aside li button').find((item) => item.textContent.startsWith('Water')));
    assert.match(focused(), /^Water/);

    release = holdRecord();
    await press(day('Dec 5,'));
    await release();
    release = holdRecord();
    await press('Previous record');
    await release();
    assert.notEqual(
      focused(),
      'nothing',
      'the arrow is off at the first version: the title of the version has the focus',
    );
  },
);
