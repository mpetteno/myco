/*
 * Choosing which plants a transplant moves: one tab stop for all of them, the arrow keys, a
 * range picked without the Shift key, marks that say what they are, and one sign for one
 * meaning in the picker and in the calendar above it. The planting method is chosen with two
 * buttons.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  activityRow,
  button,
  choosePlanDate,
  click,
  currentForm,
  editDraft,
  open,
  planCalendar,
  planCards,
  planDay,
  rowButton,
  transplantReadinessFixture,
} from '../../support/ui/workspace.mjs';

// The fixture's area has two rows of three plants, down the bed.
const DAY = '2026-04-25';

// The transplant card at a day whose plants were all taken away, as a day chosen starts with every one of them.
async function openPicker(t, fixture = transplantReadinessFixture()) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const card = planCards('Transplant')[0];
  if (!card.open) await act(async () => card.querySelector(':scope > summary').click());
  await choosePlanDate(card, DAY);
  await act(async () => rowButton(planCards('Transplant')[0], 'Clear selection').click());
}

const card = () => planCards('Transplant')[0];
const plants = () => [...card().querySelectorAll('button[aria-label^="Type A, row"]')];
const chosen = () => plants().map((plant) => plant.getAttribute('aria-pressed') === 'true');
const press = (plant) => act(async () => plant.click());

async function key(name) {
  await act(async () =>
    document.activeElement.dispatchEvent(
      new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
    ),
  );
}

test('a day chosen for a transplant starts with all its plants', async (t) => {
  await openPicker(t);
  await press(rowButton(card(), 'Select all available'));
  await choosePlanDate(card(), '2026-04-28');
  assert.ok(chosen().every(Boolean), 'another day moves them all');
  assert.doesNotMatch(planDay(card(), DAY).textContent, /◐/);
  await press(plants()[0]);
  await choosePlanDate(card(), DAY);
  assert.equal(chosen().length, 1, 'with a plant left, the other day is one more');
});

test('the plants are one stop for the Tab key and the arrows move between them', async (t) => {
  await openPicker(t);
  const stops = () => plants().filter((plant) => plant.tabIndex === 0);
  const at = () => plants().indexOf(document.activeElement);
  assert.deepEqual(stops(), [plants()[0]]);
  await act(async () => plants()[0].focus());
  await key('ArrowDown');
  assert.equal(at(), 1);
  assert.deepEqual(stops(), [plants()[1]]);
  await key('ArrowRight');
  assert.equal(at(), 4, 'the same place in the next row');
  await key('ArrowRight');
  assert.equal(at(), 4, 'there is no row after the last');
  await key('End');
  assert.equal(at(), 5);
  await key('ArrowDown');
  assert.equal(at(), 5, 'the row ends there');
  await key('Home');
  await key('ArrowLeft');
  assert.equal(at(), 0);
  assert.ok(
    chosen().every((value) => !value),
    'moving chooses nothing',
  );
});

test('Select a range changes every plant from the first pressed to the last', async (t) => {
  await openPicker(t);
  const range = () => rowButton(card(), 'Select a range');
  assert.equal(range().getAttribute('aria-pressed'), 'false');
  await press(range());
  assert.equal(range().getAttribute('aria-pressed'), 'true');
  assert.match(card().textContent, /Choose the first plant\./);
  await press(plants()[1]);
  assert.match(card().textContent, /Now choose the last plant\./);
  await press(plants()[4]);
  assert.deepEqual(chosen(), [false, true, true, true, true, false]);
  assert.equal(range().getAttribute('aria-pressed'), 'false');
  await press(plants()[0]);
  assert.deepEqual(chosen(), [true, true, true, true, true, false], 'one plant at a time again');
  await press(range());
  await press(plants()[2]);
  await press(plants()[3]);
  assert.deepEqual(chosen(), [true, true, false, false, true, false], 'a range that starts by taking a plant away');
  await press(range());
  await press(rowButton(card(), 'Clear selection'));
  assert.equal(range().getAttribute('aria-pressed'), 'false');
});

test('a sign means one thing in the picker and in the calendar above it', async (t) => {
  await openPicker(t);
  await press(rowButton(card(), 'Select all available'));
  assert.match(planDay(card(), DAY).textContent, /◐ 6/);
  const legend = planCalendar(card()).querySelector('[data-calendar-legend]').textContent;
  for (const words of ['◐ Draft', '◷ Scheduled', '● Completed', '– Cancelled'])
    assert.ok(legend.includes(words), `${words} in ${legend}`);
  await press(plants()[5]);
  await press(rowButton(card(), 'Schedule'));
  await choosePlanDate(card(), '2026-04-28');
  const taken = [...card().querySelectorAll('[role="img"][aria-label^="Type A, row"]')];
  assert.equal(taken.length, 5);
  assert.match(taken[0].getAttribute('aria-label'), / · Scheduled$/);
  assert.equal(taken[0].textContent.trim(), '◷');
});

// The picker of an area whose crop is transplanted, with the two buttons of its planting method.
async function openMethods(t) {
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await openPicker(t, fixture);
}

const methods = () => [...currentForm().querySelectorAll('[role="group"][aria-label="Planting method"] button')];

test('the planting method is two buttons, the one in use pressed', async (t) => {
  await openMethods(t);
  assert.deepEqual(
    methods().map((item) => [item.textContent, item.getAttribute('aria-pressed')]),
    [
      ['Direct sowing', 'false'],
      ['Transplant', 'true'],
    ],
  );
});

test('the planting method in use, pressed again, saves nothing', async (t) => {
  await openMethods(t);
  await press(methods()[1]);
  assert.equal(globalThis.__fixture.draftWrites, undefined);
});

test('the other planting method turns the transplant into a direct sowing, with nothing left to save', async (t) => {
  await openMethods(t);
  await press(methods()[0]);
  assert.ok(activityRow('Direct sowing'));
  assert.deepEqual(
    methods().map((item) => item.getAttribute('aria-pressed')),
    ['true', 'false'],
  );
  assert.equal(button('Save and leave'), undefined);
});

test('the headings of the plan go down one level at a time', async (t) => {
  await openPicker(t);
  const levels = [
    ...currentForm()
      .closest('section:is([aria-label="Actual state"], [aria-label="Drafts"]), main, body')
      .querySelectorAll('h1, h2, h3, h4, h5, h6'),
  ]
    .filter((heading) => !heading.closest('[hidden]'))
    .map((heading) => [Number(heading.tagName[1]), heading.textContent]);
  let above = 1;
  for (const [level, text] of levels) {
    assert.ok(level <= above + 1, `${text}: h${level} after h${above}`);
    above = level;
  }
  const level = (text) => levels.find(([, words]) => words.startsWith(text))?.[0];
  assert.ok(level('March 2026') > level('Draft calendar'), 'a month is under its section');
  assert.ok(level('Apr 25, 2026') > level('Herbs'), 'a day of a card is under its bed');
});
