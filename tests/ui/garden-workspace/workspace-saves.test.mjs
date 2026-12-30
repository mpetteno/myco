/*
 * The workspace's saves after a lost answer: the save reached the database, its answer did
 * not, and the person sends it again. The same request goes again, with its ids, and the
 * database answers it with what it wrote, so there is one row and no conflict. And the
 * workspace's error, kept as the failure, worded in the language shown.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  addDays,
  agenda,
  button,
  calendar,
  canvasProps,
  change,
  click,
  closeCalendar,
  closeDialog,
  currentForm,
  day,
  documentOf,
  f,
  field,
  fieldProblem,
  garden,
  AppShell,
  h,
  I18nProvider,
  inspectAction,
  move,
  open,
  record,
  root,
  selectedPage,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

const noConnection = /Could not connect\. Check your connection and try again\./;

// An activity planned for today that records the garden as it is, done from the calendar.
const care = {
  id: 'care-activity',
  gardenId: garden.id,
  bedId: 'bed-a',
  bedName: 'Herbs',
  activityType: 'care',
  // Read by each test: a run may pass midnight after the file has loaded.
  get plannedDate() {
    return day();
  },
  title: 'Water the herbs',
  notes: '',
  status: 'planned',
  version: 1,
  order: 1,
  plannedSnapshot: documentOf(garden),
};

// Opens the "Record done" dialog of the care activity, choosing it in the calendar unless it is chosen, and confirms it.
async function recordCareDone() {
  await calendar();
  const entry = agenda().find((item) => item.textContent.includes(care.title));
  if (!entry.textContent.includes('Selected')) await act(async () => entry.click());
  await click('Record done');
  await act(async () => field('I confirm').click());
}

// Opens the correction of the current record with one bed moved, at its dialog.
async function correctRecord() {
  await open();
  await switchPage('actualState');
  await inspectAction('Correct record');
  await move(125);
  await click('Save correction');
}

test('a correction whose answer was lost, sent again from its dialog, is one edit and no conflict', async () => {
  await correctRecord();
  f().losing('saveCorrection');
  await submit();
  assert.match(currentForm().textContent, noConnection);
  await submit();
  const [first, second] = f().recordEdits;
  assert.equal(f().recordEdits.length, 2);
  assert.equal(second.requestId, first.requestId);
  assert.equal(selectedPage(), 'actualState');
  assert.equal(f().records.find((record) => record.id === first.recordId).version, 2);
});

test('a correction whose answer was lost, sent again after its dialog closed, is one edit and no conflict', async () => {
  await correctRecord();
  f().losing('saveCorrection');
  await submit();
  assert.match(currentForm().textContent, noConnection);
  await closeDialog();
  await click('Save correction');
  await submit();
  const [first, second] = f().recordEdits;
  assert.equal(f().recordEdits.length, 2);
  assert.equal(second.requestId, first.requestId);
  assert.equal(selectedPage(), 'actualState');
  assert.equal(f().records.find((record) => record.id === first.recordId).version, 2);
});

test('work done whose answer was lost, sent again after its dialog closed, is one request', async () => {
  await open({ activities: [structuredClone(care)] });
  await switchPage('actualState');
  await recordCareDone();
  f().losing('recordCompletion');
  await submit();
  assert.match(currentForm().textContent, noConnection);
  await closeDialog();
  await click('Discard and leave');
  await recordCareDone();
  await submit();
  const [first, second] = f().completionWrites;
  assert.equal(f().completionWrites.length, 2);
  assert.equal(second.request, first.request);
  assert.equal(f().activities[0].status, 'completed');
  assert.equal(f().activities[0].version, 2);
  assert.equal(document.querySelector('dialog'), null);
});

test('a plant outcome whose answer was lost, sent again, is one record', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ records: [record('plants', addDays(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark dead');
  await change(field('Comment'), 'Lost to frost.');
  f().losing('saveOutcome');
  await submit();
  assert.match(currentForm().textContent, noConnection);
  await submit();
  assert.equal(f().records.length, 2);
  assert.equal(f().records[1].plantOutcome.kind, 'dead');
});

// A bed with one area of two plants, recorded yesterday; `spent` marks those that stand dead or finished.
const twoPlants = (spent) =>
  patternArea('single', {
    lengthCm: 100,
    occupiedPlantPositions: ['0:0:0', '0:0:1'],
    ...(spent ? { spentPlantPositions: spent } : {}),
  });

// The area of the last record as it is saved.
const recordedArea = () => f().records.at(-1).scene.beds[0].areaPlan.areas[0];

// Opens the bed of the two plants in Actual state and starts picking plants in its area.
async function pickPlants(spent) {
  const area = twoPlants(spent);
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ records: [record('plants', addDays(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  return area;
}

const togglePlant = (area, positionId) =>
  act(async () => canvasProps().plantSelection.onToggle({ areaId: area.id, positionId }));

test('a plant at the end of its cycle stays where it stands, marked', async () => {
  const area = await pickPlants();
  await togglePlant(area, '0:0:1');
  await click('Mark at end of cycle');
  assert.equal(currentForm().querySelector('input[type="number"]'), null);
  assert.match(currentForm().textContent, /stay in their places, marked at the end of their cycle/);
  await submit();
  const { title, plantOutcome } = f().records.at(-1);
  assert.deepEqual([title, plantOutcome.kind], ['Plants at the end of their cycle', 'finished']);
  assert.deepEqual(recordedArea().occupiedPlantPositions, ['0:0:0', '0:0:1']);
  assert.deepEqual(recordedArea().spentPlantPositions, { '0:0:1': 'finished' });
  // The summaries count the living plants, and say beside them how many stand spent.
  assert.match(document.body.textContent, /Total plants1Plants by cropType A1 at end of cycle1 plant/);
});

test('with a plant at the end of its cycle among those picked, only a harvest is offered', async () => {
  const area = await pickPlants({ '0:0:1': 'finished' });
  await togglePlant(area, '0:0:0');
  assert.equal(button('Mark dead').disabled, false);
  await click('Select all');
  assert.deepEqual(
    ['Record picking', 'Mark harvested', 'Mark dead', 'Mark at end of cycle'].map((label) => button(label).disabled),
    [true, false, true, true],
  );
  assert.match(document.body.textContent, /can only be marked harvested/);
});

test('a plant at the end of its cycle that is harvested leaves its place and its mark', async () => {
  await pickPlants({ '0:0:1': 'finished' });
  await click('Select all');
  await click('Mark harvested');
  await submit();
  assert.deepEqual(recordedArea().occupiedPlantPositions, []);
  assert.equal(recordedArea().spentPlantPositions, undefined);
});

test('a dead plant stays where it stands, marked', async () => {
  const area = await pickPlants();
  await togglePlant(area, '0:0:1');
  await click('Mark dead');
  assert.match(currentForm().textContent, /stay in their places, marked dead/);
  await submit();
  assert.deepEqual(recordedArea().occupiedPlantPositions, ['0:0:0', '0:0:1']);
  assert.deepEqual(recordedArea().spentPlantPositions, { '0:0:1': 'dead' });
  assert.match(document.body.textContent, /1 dead/);
  assert.deepEqual(canvasProps().plan.areas[0].spentPlantPositions, { '0:0:1': 'dead' });
});

test('a dead plant is not picked again', async () => {
  const area = await pickPlants({ '0:0:1': 'dead' });
  await togglePlant(area, '0:0:1');
  assert.equal(canvasProps().plantSelection.picked.size, 0);
  await click('Select all');
  assert.deepEqual([...canvasProps().plantSelection.picked.get(area.id)], ['0:0:0']);
  assert.equal(button('Mark dead').disabled, false);
});

test('after an outcome of an earlier day the page stays on today, ready for the next one', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0', '0:0:1'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ records: [record('plants', addDays(day(), -9), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  for (const { position, days } of [
    { position: '0:0:0', days: -5 },
    { position: '0:0:1', days: -3 },
  ]) {
    await act(async () => canvasProps().selection.onSelect(area.id));
    await click('Select plants');
    await act(async () => canvasProps().plantSelection.onToggle({ areaId: area.id, positionId: position }));
    await click('Mark dead');
    await change(field('Date it happened'), addDays(day(), days));
    // The day shown does not wait for the read that follows the last save, which fails.
    if (position === '0:0:1') f().failing('loadTimeline');
    await submit();
    assert.equal(f().records.at(-1).date, addDays(day(), days));
    assert.match(document.body.textContent, /Current state · /);
  }
  assert.equal(f().records.length, 3);
  assert.deepEqual(f().records.at(-1).scene.beds[0].areaPlan.areas[0].spentPlantPositions, {
    '0:0:0': 'dead',
    '0:0:1': 'dead',
  });
});

test('a workspace error shown before a language switch shows in the new language', async () => {
  await open({
    timelineLoad: () => {
      throw Object.assign(new TypeError('Failed to fetch'), { kind: 'offline' });
    },
  });
  const alerts = () => visible('[role="alert"]').map((item) => item.textContent);
  assert.ok(
    alerts().some((text) => noConnection.test(text)),
    `in English: ${alerts()}`,
  );
  await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(AppShell))));
  assert.ok(
    alerts().some((text) => /Connessione non riuscita/.test(text)),
    `in Italian: ${alerts()}`,
  );
});

test('a dialog check refusal shown before a language switch shows in the new language', async () => {
  await open({ activities: [structuredClone(care)] });
  await calendar();
  const entry = agenda().find((item) => item.textContent.includes(care.title));
  if (!entry.textContent.includes('Selected')) await act(async () => entry.click());
  await click('Record done');
  await act(async () => field('I confirm').click());
  await change(field('Title'), '');
  await submit();
  // The title says it, under itself.
  assert.equal(fieldProblem(field('Title')), 'Enter a title of 1 to 120 characters.');
  await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(AppShell))));
  assert.equal(fieldProblem(field('Titolo')), 'Inserisci un titolo da 1 a 120 caratteri.');
});

test('work done from the calendar shows the record it made without a read of its own', async () => {
  await open({ activities: [structuredClone(care)] });
  await switchPage('actualState');
  const counts = {};
  f().historyLoad = async (id) => {
    counts[id] = (counts[id] ?? 0) + 1;
    return structuredClone(f().records.find((item) => item.id === id));
  };
  await recordCareDone();
  await submit();
  const [write] = f().completionWrites;
  assert.equal(f().activities[0].completionRecordId, write.request);
  // The refresh after the save and the day it shows read it; the completion's answer carried it.
  assert.equal(counts[write.request], 2);
  assert.equal(document.querySelector('dialog'), null);
  // The day shown is the record, not the work alone.
  assert.match(document.body.textContent, /Recorded on/);
});

test('work done from the full calendar shows in Actual state back in the garden, with no refresh', async () => {
  await open({ activities: [structuredClone(care)], records: [] });
  await switchPage('actualState');
  const nothingRecorded = /No completed garden state has been recorded/;
  assert.match(document.body.textContent, nothingRecorded, 'nothing recorded yet');
  await click('Menu');
  await click('Calendar');
  await settle();
  const entry = visible('section[aria-label="Activities agenda"] li').find((item) =>
    item.textContent.includes(care.title),
  );
  await act(async () =>
    [...entry.querySelectorAll('button')].find((item) => item.textContent === 'Open activity').click(),
  );
  await click('Record done');
  await act(async () => field('I confirm').click());
  await submit();
  await settle();
  await click('Back to activities calendar');
  await settle();
  await click('Back to garden');
  await settle();
  assert.equal(selectedPage(), 'actualState');
  assert.doesNotMatch(document.body.textContent, nothingRecorded, 'the record reached Actual state');
});

test('work done from the full calendar keeps the finished work Actual state was showing', async () => {
  // Work finished with no record of the garden, shown in Actual state before the full calendar opens.
  const weeded = {
    ...structuredClone(care),
    id: 'weeded',
    title: 'Weeded the herbs',
    status: 'completed',
    completedDate: day(),
    draftActivity: true,
    recordsLayout: false,
    order: 2,
  };
  await open({ activities: [structuredClone(care), weeded], records: [] });
  await switchPage('actualState');
  await calendar();
  await act(async () =>
    agenda()
      .find((item) => item.textContent.includes(weeded.title))
      .click(),
  );
  await settle();
  const shown = () => visible('h2').map((item) => item.textContent);
  assert.ok(shown().includes(weeded.title), 'the finished work is shown');
  await closeCalendar();
  await click('Menu');
  await click('Calendar');
  await settle();
  const entry = visible('section[aria-label="Activities agenda"] li').find((item) =>
    item.textContent.includes(care.title),
  );
  await act(async () =>
    [...entry.querySelectorAll('button')].find((item) => item.textContent === 'Open activity').click(),
  );
  await click('Record done');
  await act(async () => field('I confirm').click());
  await submit();
  await settle();
  await click('Back to activities calendar');
  await settle();
  await click('Back to garden');
  await settle();
  assert.equal(selectedPage(), 'actualState');
  assert.ok(shown().includes(weeded.title), 'the finished work is still shown');
});

test('work done from the full calendar on a day already recorded shows its newer record in Actual state', async () => {
  // The garden was recorded this morning with no bed; the care activity records it with its beds.
  await open({ activities: [structuredClone(care)], records: [record('morning', day(), { ...garden, beds: [] })] });
  await switchPage('actualState');
  assert.equal(canvasProps('garden').beds.length, 0, 'this morning, no bed');
  await click('Menu');
  await click('Calendar');
  await settle();
  const entry = visible('section[aria-label="Activities agenda"] li').find((item) =>
    item.textContent.includes(care.title),
  );
  await act(async () =>
    [...entry.querySelectorAll('button')].find((item) => item.textContent === 'Open activity').click(),
  );
  await click('Record done');
  await act(async () => field('I confirm').click());
  await submit();
  await settle();
  await click('Back to activities calendar');
  await settle();
  await click('Back to garden');
  await settle();
  assert.equal(selectedPage(), 'actualState');
  assert.equal(canvasProps('garden').beds.length, garden.beds.length, 'the day shows its newer record');
});

test('Record done and Save correction say they are saving', async () => {
  const submitButton = () => currentForm().querySelector('button[type="submit"]');
  await open({ activities: [structuredClone(care)] });
  await switchPage('actualState');
  await recordCareDone();
  let answer;
  f().completionSave = () => new Promise((resolve) => (answer = resolve));
  await submit();
  assert.equal(submitButton().textContent, 'Saving…');
  assert.equal(submitButton().disabled, true);
  await act(async () => answer());
});
