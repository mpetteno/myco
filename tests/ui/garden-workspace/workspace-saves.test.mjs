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
  garden,
  GardensWorkspace,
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

// A task planned for today that records the garden as it is, done from the calendar.
const care = {
  id: 'care-task',
  gardenId: garden.id,
  bedId: 'bed-a',
  bedName: 'Herbs',
  activityType: 'care',
  plannedDate: day(),
  title: 'Water the herbs',
  notes: '',
  status: 'planned',
  version: 1,
  order: 1,
  plannedSnapshot: documentOf(garden),
};

// Opens the "Record done" dialog of the care task, choosing it in the calendar unless it is chosen, and confirms it.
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
  await switchPage('inspect');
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
  const [first, second] = f().historyEdits;
  assert.equal(f().historyEdits.length, 2);
  assert.equal(second.requestId, first.requestId);
  assert.equal(selectedPage(), 'inspect');
  assert.equal(f().historyEvents.find((event) => event.id === first.eventId).eventVersion, 2);
});

test('a correction whose answer was lost, sent again after its dialog closed, is one edit and no conflict', async () => {
  await correctRecord();
  f().losing('saveCorrection');
  await submit();
  assert.match(currentForm().textContent, noConnection);
  await closeDialog();
  await click('Save correction');
  await submit();
  const [first, second] = f().historyEdits;
  assert.equal(f().historyEdits.length, 2);
  assert.equal(second.requestId, first.requestId);
  assert.equal(selectedPage(), 'inspect');
  assert.equal(f().historyEvents.find((event) => event.id === first.eventId).eventVersion, 2);
});

test('work done whose answer was lost, sent again after its dialog closed, is one request', async () => {
  await open({ tasks: [structuredClone(care)] });
  await switchPage('inspect');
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
  assert.equal(f().tasks[0].status, 'completed');
  assert.equal(f().tasks[0].version, 2);
  assert.equal(document.querySelector('dialog'), null);
});

test('a plant outcome whose answer was lost, sent again, is one record', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ historyEvents: [record('plants', addDays(day(), -1), recorded)] });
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
  assert.equal(f().historyEvents.length, 2);
  assert.equal(f().historyEvents[1].plantOutcome.kind, 'dead');
});

test('a workspace error shown before a language switch shows in the new language', async () => {
  const bin = { id: crypto.randomUUID(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 450, yCm: 450 };
  await open({ historyEvents: [record('current', day(), { ...garden, composters: [bin] })] });
  f().failing('saveComposter');
  await act(async () => canvasProps('garden').handlers.onMoveComposter(bin.id, { xCm: 300, yCm: 300 }));
  const alerts = () => visible('[role="alert"]').map((item) => item.textContent);
  assert.ok(
    alerts().some((text) => noConnection.test(text)),
    `in English: ${alerts()}`,
  );
  await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(GardensWorkspace))));
  assert.ok(
    alerts().some((text) => /Connessione non riuscita/.test(text)),
    `in Italian: ${alerts()}`,
  );
});

const checkAfterSwitch = { todo: 'red: the dialog keeps the check as worded when it ran (Stage 6zl-2)' };

test('a dialog check refusal shown before a language switch shows in the new language', checkAfterSwitch, async () => {
  await open({ tasks: [structuredClone(care)] });
  await calendar();
  const entry = agenda().find((item) => item.textContent.includes(care.title));
  if (!entry.textContent.includes('Selected')) await act(async () => entry.click());
  await click('Record done');
  await act(async () => field('I confirm').click());
  await change(field('Title'), '');
  await submit();
  const alerts = () => visible('[role="alert"]').map((item) => item.textContent);
  assert.ok(alerts().includes('Enter a title of 1 to 120 characters.'), `in English: ${alerts()}`);
  await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(GardensWorkspace))));
  assert.ok(alerts().includes('Inserisci un titolo da 1 a 120 caratteri.'), `in Italian: ${alerts()}`);
});

test('work done from the calendar shows the record it made without a read of its own', async () => {
  await open({ tasks: [structuredClone(care)] });
  await switchPage('inspect');
  const counts = {};
  f().historyLoad = async (id) => {
    counts[id] = (counts[id] ?? 0) + 1;
    return structuredClone(f().historyEvents.find((item) => item.id === id));
  };
  await recordCareDone();
  await submit();
  const [write] = f().completionWrites;
  assert.equal(f().tasks[0].completionEventId, write.request);
  // The refresh after the save and the day it shows read it; the completion's answer carried it.
  assert.equal(counts[write.request], 2);
  assert.equal(document.querySelector('dialog'), null);
  // The day shown is the record, not the work alone.
  assert.match(document.body.textContent, /Recorded on/);
});

test('work done from the full calendar shows in Actual state back in the garden, with no refresh', async () => {
  await open({ tasks: [structuredClone(care)], historyEvents: [] });
  await switchPage('inspect');
  const nothingRecorded = /No completed garden state has been recorded/;
  assert.match(document.body.textContent, nothingRecorded, 'nothing recorded yet');
  await click('App menu');
  await click('Calendar');
  await settle();
  const entry = visible('section[aria-label="Work agenda"] li').find((item) => item.textContent.includes(care.title));
  await act(async () =>
    [...entry.querySelectorAll('button')].find((item) => item.textContent === 'Open activity').click(),
  );
  await click('Record done');
  await act(async () => field('I confirm').click());
  await submit();
  await settle();
  await click('Back to work calendar');
  await settle();
  await click('Back to garden');
  await settle();
  assert.equal(selectedPage(), 'inspect');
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
  await open({ tasks: [structuredClone(care), weeded], historyEvents: [] });
  await switchPage('inspect');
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
  await click('App menu');
  await click('Calendar');
  await settle();
  const entry = visible('section[aria-label="Work agenda"] li').find((item) => item.textContent.includes(care.title));
  await act(async () =>
    [...entry.querySelectorAll('button')].find((item) => item.textContent === 'Open activity').click(),
  );
  await click('Record done');
  await act(async () => field('I confirm').click());
  await submit();
  await settle();
  await click('Back to work calendar');
  await settle();
  await click('Back to garden');
  await settle();
  assert.equal(selectedPage(), 'inspect');
  assert.ok(shown().includes(weeded.title), 'the finished work is still shown');
});

test('work done from the full calendar on a day already recorded shows its newer record in Actual state', async () => {
  // The garden was recorded this morning with no bed; the care task records it with its beds.
  await open({ tasks: [structuredClone(care)], historyEvents: [record('morning', day(), { ...garden, beds: [] })] });
  await switchPage('inspect');
  assert.equal(canvasProps('garden').beds.length, 0, 'this morning, no bed');
  await click('App menu');
  await click('Calendar');
  await settle();
  const entry = visible('section[aria-label="Work agenda"] li').find((item) => item.textContent.includes(care.title));
  await act(async () =>
    [...entry.querySelectorAll('button')].find((item) => item.textContent === 'Open activity').click(),
  );
  await click('Record done');
  await act(async () => field('I confirm').click());
  await submit();
  await settle();
  await click('Back to work calendar');
  await settle();
  await click('Back to garden');
  await settle();
  assert.equal(selectedPage(), 'inspect');
  assert.equal(canvasProps('garden').beds.length, garden.beds.length, 'the day shows its newer record');
});
