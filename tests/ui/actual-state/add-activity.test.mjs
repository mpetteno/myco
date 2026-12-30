/*
 * Work added without a draft, such as laying irrigation: from the calendar of Actual state, from
 * its left bar, the full calendar and on a phone, planned for a day or recorded at once as done on a past one.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { openCalendar, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  addDays,
  button,
  calendar,
  calendarDate,
  change,
  click,
  day,
  emulatePhone,
  f,
  field,
  fieldProblem,
  garden,
  open,
  openDialogs,
  record,
  root,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

const doneBox = () => document.querySelector('dialog[open] input[type="checkbox"]');
const recorded = () => ({ records: [record('start', addDays(day(), -30), garden)] });

async function send() {
  await submit();
  await settle();
}

// Opens Add activity from the calendar of Actual state, on today.
async function addOnCalendar() {
  await open(recorded());
  await calendar();
  await click('Add activity');
}

// Adds work on a bed from the calendar of Actual state, with a title and notes.
async function dripLinesAdded() {
  await addOnCalendar();
  await change(field('Title'), 'Lay the drip lines');
  await change(field('Scope'), 'bed-a');
  await change(field('Notes'), 'Two lines');
  await send();
}

test('Add activity on the calendar opens on the day shown, as work still to do', async () => {
  await addOnCalendar();
  assert.deepEqual(openDialogs(), ['Add activity']);
  assert.equal(field('Date').value, day());
  assert.equal(doneBox().checked, false, 'work of today may still have to be done');
});

test('work added on a day of the calendar is planned work of its bed', async () => {
  await dripLinesAdded();
  assert.deepEqual(openDialogs(), []);
  const [write] = f().addWrites;
  assert.equal(write.done, false);
  assert.equal(write.details.activityType, 'other');
  assert.equal(write.details.bedId, 'bed-a');
  assert.equal(f().activities[0].status, 'planned');
});

test('work added on the calendar shows in words with its actions', async () => {
  await dripLinesAdded();
  const main = visible('main, section[aria-label="Actual state"]').at(-1).textContent;
  assert.match(main, /Lay the drip lines/);
  assert.match(main, /Two lines/);
  assert.doesNotMatch(main, /no saved garden arrangement/);
  assert.ok(button('Record done'));
  assert.ok(button('Cancel planned activity'));
});

// Opens Add activity from the calendar of a bed that is open in Actual state.
async function addFromBed() {
  await open(recorded());
  await click('Select fixture bed');
  await click('Inspect bed');
  await calendar();
  await click('Add activity');
}

test('from a bed the dialog opens on it', async () => {
  await addFromBed();
  assert.equal(field('Scope').value, 'bed-a');
  await change(field('Title'), 'Put up the nets');
  await send();
  assert.equal(f().activities[0].bedId, 'bed-a');
});

test('Show the whole day, after work was added from a bed, returns to the bed', async () => {
  await addFromBed();
  await change(field('Title'), 'Put up the nets');
  await send();
  await click('Show the whole day');
  await settle();
  assert.equal(visible('h1')[0].textContent, 'Herbs');
});

test('the button of the left bar adds work on the whole garden, or on the bed selected', async () => {
  await open(recorded());
  const bar = visible('[data-canvas-sidebar="garden"]')[0];
  assert.ok(bar.contains(button('Add activity')));
  assert.ok(bar.contains(button('Add note')));
  await click('Add activity');
  assert.equal(field('Scope').value, '');
  assert.equal(field('Date').value, day());
  await click('Cancel');
  await click('Select fixture bed');
  await click('Add activity');
  assert.equal(field('Scope').value, 'bed-a');
  await change(field('Title'), 'Put up the nets');
  await send();
  assert.equal(f().activities[0].bedId, 'bed-a');
  assert.ok(button('Record done'), 'the new activity opens');
});

test('the button of the left bar adds work on the bed open', async () => {
  await open(recorded());
  await click('Select fixture bed');
  await click('Inspect bed');
  await click('Add activity');
  assert.equal(field('Scope').value, 'bed-a');
});

test('the button of the left bar adds work on the day shown, done when the day is past', async () => {
  await open(recorded());
  const past = addDays(day(), -10);
  await calendar();
  await change(calendarDate(), past);
  await click('Calendar');
  assert.equal(button('Add note'), undefined, 'notes are of today');
  await click('Add activity');
  assert.equal(field('Date').value, past);
  assert.equal(doneBox().checked, true);
});

test('the left bar leaves Add activity to an open calendar', async () => {
  await open(recorded());
  await calendar();
  const bar = visible('[data-canvas-sidebar]')[0];
  assert.ok(button('Add activity'));
  assert.ok(!bar?.contains(button('Add activity')));
});

test('on a phone the garden map offers it too, and the new activity opens', async () => {
  const restore = emulatePhone();
  try {
    await open(recorded());
    await click('View garden map');
    await click('Add activity');
    await change(field('Title'), 'Oil the tools');
    await send();
    assert.deepEqual(openDialogs(), ['Calendar'], 'the calendar holds the actions of the activity');
    assert.equal(f().activities[0].bedId, '');
    assert.match(document.body.textContent, /Oil the tools/);
    assert.ok(button('Record done'));
  } finally {
    await act(async () => root.unmount());
    restore();
  }
});

test('work of a past day is taken as done, before the garden was first recorded too', async () => {
  await open(recorded());
  await calendar();
  await click('Add activity');
  const past = addDays(day(), -60);
  await change(field('Date'), past);
  assert.equal(doneBox().checked, true);
  assert.ok(document.querySelector('dialog[open] input[type="file"]'), 'work done takes photos');
  await change(field('Title'), 'Put up the nets');
  await send();
  const [activity] = f().activities;
  assert.equal(activity.status, 'completed');
  assert.equal(activity.completedDate, past);
  assert.equal(f().records.length, 1, 'the garden is as it was');
});

// What the open dialog says went wrong, outside its fields.
const alerts = () =>
  [...document.querySelectorAll('dialog[open] [role="alert"]')].map((line) => line.textContent).filter(Boolean);

test('work without a title is not sent: the title says why and takes the focus', async () => {
  await open(recorded());
  await calendar();
  await click('Add activity');
  await send();
  assert.equal(fieldProblem(field('Title')), 'Enter a title of 1 to 120 characters.');
  assert.equal(document.activeElement, field('Title'));
  assert.equal(fieldProblem(field('Date')), '');
  assert.deepEqual(alerts(), [], 'what a field says is not said above the fields too');
  assert.equal(f().addWrites, undefined);
  await change(field('Title'), 'Put up the nets');
  await send();
  assert.equal(f().activities[0].title, 'Put up the nets');
});

test('work done cannot be dated ahead: the date says why and takes the focus', async () => {
  await open(recorded());
  await calendar();
  await click('Add activity');
  await change(field('Title'), 'Put up the nets');
  await act(async () => doneBox().click());
  await change(field('Date'), addDays(day(), 2));
  await send();
  assert.match(fieldProblem(field('Date')), /today or an earlier date/);
  assert.equal(document.activeElement, field('Date'));
  assert.equal(fieldProblem(field('Title')), '');
  assert.deepEqual(alerts(), []);
  assert.equal(f().addWrites, undefined);
});

test('what no single field explains is said above the fields: an instruction left empty', async () => {
  await open(recorded());
  await calendar();
  await click('Add activity');
  await change(field('Title'), 'Put up the nets');
  await click('Add work item');
  await send();
  assert.deepEqual(alerts(), ['Each checklist item needs a unique ID and an instruction of 1 to 500 characters.']);
  assert.equal(fieldProblem(field('Title')), '');
  assert.equal(f().addWrites, undefined);
});

test('work whose answer was lost is added once when it is sent again', async () => {
  await open(recorded());
  await calendar();
  await click('Add activity');
  await change(field('Title'), 'Lay the drip lines');
  f().losing('addActivity');
  await send();
  assert.deepEqual(openDialogs(), ['Add activity'], 'the dialog stays with what could not be confirmed');
  await send();
  assert.deepEqual(openDialogs(), []);
  const [first, again] = f().addWrites;
  assert.equal(again.request, first.request, 'the same request is sent again');
  assert.equal(f().activities.length, 1);
  assert.match(visible('main, section[aria-label="Actual state"]').at(-1).textContent, /Lay the drip lines/);
});

test('from the full calendar work is added on the day shown and opens over it', async () => {
  await open(recorded());
  await openCalendar();
  await click('Add activity');
  assert.deepEqual(openDialogs(), ['Add activity']);
  await change(field('Title'), 'Oil the tools');
  await send();
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().activities[0].title, 'Oil the tools');
  assert.match(document.body.textContent, /Oil the tools/);
});

test('on a phone work is added from Activities, and its details open', async () => {
  const restore = emulatePhone();
  try {
    await open(recorded());
    await click('Activities');
    await click('Add activity');
    await change(field('Title'), 'Lay the drip lines');
    await send();
    assert.deepEqual(openDialogs(), []);
    assert.equal(visible('h1')[0].textContent, 'Lay the drip lines');
    assert.ok(button('Record done'));
  } finally {
    await act(async () => root.unmount());
    restore();
  }
});

const dialog = () => document.querySelector('dialog[open]');

const labelled = (label) =>
  [...dialog().querySelectorAll('label')]
    .find((item) => item.textContent.startsWith(label))
    .querySelector('input, select');

const press = (name) =>
  act(async () => [...dialog().querySelectorAll('button')].find((item) => item.textContent === name).click());

// What the first activity of the garden spread: the name, the grams and how many areas of each material.
const kept = () => f().activities[0].completedAmendments.map(({ name, grams, areas }) => [name, grams, areas.length]);

async function spread(kilos) {
  await change(labelled('Material'), 'compost');
  await change(labelled('Amount'), kilos);
  await press('Add');
}

// Opens Add activity on the selected bed of a garden that has compost, with a title and a past day.
async function feedDialog() {
  const category = { id: 'compost', name: 'Compost', version: 1, preparation_kind: 'compost' };
  await open({ ...recorded(), productCatalogue: { products: [], rates: [], categories: [category] } });
  await click('Select fixture bed');
  await click('Add activity');
  await change(field('Title'), 'Feed the bed');
  await change(field('Date'), addDays(day(), -10));
}

// Records care of the bed done ten days ago, with 5 kg of compost spread.
async function bedFed() {
  await feedDialog();
  await change(field('Activity'), 'care');
  await settle();
  await spread('5');
  await send();
}

// Opens the correction of what the care spread and puts `kilos` of compost in place of what it had.
async function correctTo(kilos) {
  await act(async () => document.querySelector('[aria-label^="Correct what was spread"]').click());
  await settle();
  await act(async () => dialog().querySelector('[aria-label^="Remove Compost"]').click());
  await spread(kilos);
}

test('care of a bed takes the materials spread, which other work does not ask', async () => {
  await feedDialog();
  assert.doesNotMatch(dialog().textContent, /Materials spread/);
  await change(field('Activity'), 'care');
  await settle();
  await spread('5');
  await send();
  assert.deepEqual(kept(), [['Compost', 5000, 0]]);
  assert.match(document.body.textContent, /5 kg Compost · Whole bed/);
});

test('what care spread can be entered later, when it was forgotten or wrong', async () => {
  await bedFed();
  await correctTo('7.5');
  await press('Save what was spread');
  await settle();
  assert.deepEqual(kept(), [['Compost', 7500, 0]]);
  assert.match(document.body.textContent, /7.5 kg Compost · Whole bed/);
});

test('what was spread, sent again after its answer was lost, is saved once', async () => {
  await bedFed();
  await correctTo('9');
  f().losing('saveAmendments');
  await press('Save what was spread');
  await settle();
  assert.ok(dialog().querySelector('[role="alert"]'), 'the answer was lost');
  await press('Save what was spread');
  await settle();
  assert.equal(dialog(), null);
  assert.deepEqual(kept(), [['Compost', 9000, 0]]);
  assert.equal(f().amendmentWrites.length, 1, 'the request sent again writes nothing more');
  assert.equal(f().activities[0].version, 2);
});

test('in Italian, work added on the calendar says its state, its day and its place', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({ ...recorded(), locale: 'it' });
  await click('Calendario');
  await click('Aggiungi attività');
  await change(field('Titolo'), 'Lay the drip lines');
  await change(field('Ambito'), 'bed-a');
  await send();
  const main = visible('main, section[aria-label="Stato attuale"]').at(-1).textContent;
  assert.match(main, /Lay the drip linesIn calendario · 20 dic 2026 · Ambito: Herbs/);
});
