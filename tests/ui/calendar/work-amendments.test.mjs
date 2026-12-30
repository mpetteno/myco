/*
 * The materials of work already done, as the full calendar corrects them: the sheet that enters
 * or corrects what was spread, and what the calendar shows once it is saved.
 * See docs/activities.md, "Base dressing".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { queries, shownAsPage } from '../../support/ui/dom.mjs';
import { activity, chooseScope, openCalendar, openTwoGardens, other, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  button,
  change,
  click,
  emulatePhone,
  f,
  garden,
  open,
  openDialogs,
  record,
  visible,
} from '../../support/ui/workspace.mjs';

// Care of the bed done on 10 December, which spread 8 kg of compost on the whole bed.
const fed = {
  ...activity('fed', garden.id, 'Feed the bed'),
  bedName: 'Herbs',
  status: 'completed',
  completedDate: '2026-12-10',
  completedAmendments: [{ id: 'line', kind: 'compost', name: 'Compost', grams: 8000, fullDose: 4000, areas: [] }],
};

// On 20 December, the full calendar of a garden with that work.
async function openFed(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({ records: [record('start', '2026-01-01', garden)], activities: [fed] });
  await openCalendar();
}

const sheet = () => document.querySelector('dialog[open]');

// The amounts of compost, by the label a screen reader says: it is not written beside the field.
const amounts = () =>
  [...sheet().querySelectorAll('label')]
    .filter((label) => label.textContent.startsWith('Amount of Compost'))
    .map((label) => label.control);

const amount = () => amounts()[0];

async function press(label) {
  await click(label);
  await settle();
}

test('what was spread is corrected from the full calendar, which then shows it', async (t) => {
  await openFed(t);
  assert.match(document.body.textContent, /8 kg Compost · Whole bed/);
  await press('Correct what was spread: Feed the bed');
  assert.deepEqual(openDialogs(), ['Materials spread · Feed the bed']);
  assert.equal(button('Save what was spread').disabled, true, 'nothing is changed yet');
  await change(amount(), '6');
  await press('Save what was spread');
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().activities[0].completedAmendments[0].grams, 6000);
  assert.match(document.body.textContent, /6 kg Compost · Whole bed/);
});

test('what was spread, just corrected, stands over a read of the work that started before it', async (t) => {
  await openFed(t);
  await press('Correct what was spread: Feed the bed');
  let release;
  f().timelineLoad = () => new Promise((resolve) => (release = resolve));
  await act(async () => void queries().refetchQueries({ queryKey: ['garden', garden.id, 'work'], exact: true }));
  assert.ok(release, 'a read of the work is on its way');
  // Only that read waits: the one the save asks for answers at once.
  f().timelineLoad = undefined;
  await change(amount(), '6');
  await press('Save what was spread');
  // The read saw the work as it was before the save, and answers after it.
  const saved = f().activities;
  f().activities = [fed];
  await act(async () => release());
  await settle();
  f().activities = saved;
  assert.match(document.body.textContent, /6 kg Compost · Whole bed/);
  assert.doesNotMatch(document.body.textContent, /8 kg Compost/);
});

test('what work of another garden spread is corrected from the full calendar, which reads that work again', async (t) => {
  const there = { ...fed, id: 'fed-there', gardenId: other.id, title: 'Feed there' };
  const records = [
    record('start', '2026-01-01', garden),
    { ...record('there', '2026-01-01', garden), gardenId: other.id },
  ];
  await openTwoGardens(t, { records, activities: [there] });
  await chooseScope('all');
  await press('Correct what was spread: Feed there');
  await change(amount(), '6');
  await press('Save what was spread');
  assert.deepEqual(openDialogs(), []);
  assert.match(document.body.textContent, /6 kg Compost · Whole bed/);
  assert.doesNotMatch(document.body.textContent, /8 kg Compost/);
});

// The garden with its bed drawn as one area, and as two.
const drawn = (...areas) => ({ ...garden, beds: [{ ...garden.beds[0], areaPlan: areaPlan(...areas) }] });
const oneArea = drawn(rows({ lengthCm: 50 }));
const twoAreas = drawn(rows({ lengthCm: 50 }), rows({ id: 'area-b', yCm: 50, lengthCm: 50 }));

// The places a material added by hand can go to.
const places = () =>
  [
    ...[...sheet().querySelectorAll('label')]
      .find((item) => item.textContent.startsWith('Where'))
      .querySelectorAll('option'),
  ].map((option) => option.textContent);

test('the sheet opened again offers the areas of the garden as recorded meanwhile', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({ records: [record('start', '2026-01-01', oneArea)], activities: [fed] });
  await openCalendar();
  await press('Correct what was spread: Feed the bed');
  assert.deepEqual(places(), ['Whole bed', 'area 1']);
  await press('Cancel');
  // A second area is recorded elsewhere, and the calendar reads the work again.
  f().records.push({ ...record('later', '2026-12-15', twoAreas), order: 2 });
  await press('Refresh calendar');
  await press('Correct what was spread: Feed the bed');
  assert.deepEqual(places(), ['Whole bed', 'area 1', 'area 2']);
});

test('an amount above the most an activity keeps is not taken', async (t) => {
  await openFed(t);
  await press('Correct what was spread: Feed the bed');
  await change(amount(), '100001');
  assert.equal(amount().getAttribute('aria-invalid'), 'true');
  assert.equal(button('Save what was spread').disabled, true, 'the amount is still the one saved');
  await change(amount(), '100000');
  assert.equal(amount().getAttribute('aria-invalid'), null);
  assert.equal(button('Save what was spread').disabled, false);
});

test('an amount just typed keeps its digits in the unit chosen after it', async (t) => {
  await openFed(t);
  await press('Correct what was spread: Feed the bed');
  const unit = () => sheet().querySelector('[aria-label^="Unit of Compost"]');
  // The amount as it was saved is the same amount in another unit.
  await change(unit(), 'g');
  assert.equal(amount().value, '8000');
  assert.equal(button('Save what was spread').disabled, true, 'nothing is changed yet');
  await change(amount(), '500');
  await change(unit(), 'kg');
  assert.equal(amount().value, '500');
  await press('Save what was spread');
  assert.equal(f().activities[0].completedAmendments[0].grams, 500000);
});

test('work that spread the most materials an activity keeps takes no other', async (t) => {
  const [line] = fed.completedAmendments;
  const full = { ...fed, completedAmendments: Array.from({ length: 50 }, (_, n) => ({ ...line, id: `line-${n}` })) };
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({ records: [record('start', '2026-01-01', garden)], activities: [full] });
  await openCalendar();
  await press('Correct what was spread: Feed the bed');
  assert.equal(amounts().length, 50);
  assert.doesNotMatch(sheet().textContent, /Add a material/);
});

test('on a phone what was spread is corrected from the activity, on a page of its own', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({ records: [record('start', '2026-01-01', garden)], activities: [fed] });
  await press('Activities');
  await press('Completed');
  await act(async () =>
    visible('button')
      .find((item) => item.textContent.startsWith('Feed the bed'))
      .click(),
  );
  await settle();
  assert.match(document.body.textContent, /8 kg Compost · Whole bed/);
  await press('Correct what was spread: Feed the bed');
  assert.ok(shownAsPage(sheet()), 'the whole title shows');
  assert.equal(sheet().querySelector('h2').textContent, 'Materials spread · Feed the bed');

  // The back arrow asks before a changed amount is lost.
  await change(amount(), '6');
  await press('Close');
  assert.ok(openDialogs().includes('Unsaved changes'));
  await press('Stay');
  await press('Save what was spread');
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().activities[0].completedAmendments[0].grams, 6000);
  assert.match(document.body.textContent, /6 kg Compost · Whole bed/);
});

test('in Italian, the calendar says what was spread and its sheet is named after the work', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({ records: [record('start', '2026-01-01', garden)], activities: [fed], locale: 'it' });
  await click('Menu');
  await press('Calendario');
  assert.match(document.body.textContent, /8 kg Compost · Tutta la proda/);
  await press('Correggi gli apporti: Feed the bed');
  assert.deepEqual(openDialogs(), ['Materiali distribuiti · Feed the bed']);
  const labels = [...sheet().querySelectorAll('label')].map((label) => label.textContent);
  assert.ok(
    labels.some((label) => label.startsWith('Quantità di Compost, Tutta la proda')),
    labels.join(' | '),
  );
});
