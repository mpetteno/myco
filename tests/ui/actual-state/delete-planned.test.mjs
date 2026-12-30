/*
 * Deleting planned work: an activity still planned or cancelled, from the calendars and on a phone, and
 * the work a draft put in the calendar when the draft is deleted.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { agendaEntry, openCalendar, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  agenda,
  button,
  calendar,
  calendarDate,
  change,
  click,
  documentOf,
  draftAction,
  editDraft,
  emulatePhone,
  f,
  garden,
  open,
  record,
  visible,
} from '../../support/ui/workspace.mjs';

const work = (id, values) => ({
  id,
  gardenId: garden.id,
  bedId: garden.beds[0].id,
  bedName: garden.beds[0].name,
  activityType: 'care',
  plannedDate: '2026-03-20',
  draftActivity: true,
  title: 'Water',
  notes: '',
  version: 1,
  order: 1,
  status: 'planned',
  plannedSnapshot: documentOf(garden),
  ...values,
});

const at = (t) => t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-12T10:00:00Z') });
const dialog = () => document.querySelector('dialog[open]');
const left = () => f().activities.map(({ id }) => id);

async function confirm(label = 'Delete activity') {
  const buttons = [...document.querySelectorAll('dialog[open]')].at(-1).querySelectorAll('button');
  await act(async () => [...buttons].find((item) => item.textContent === label).click());
  await settle();
}

async function openDay(t, activity = work('orphan')) {
  at(t);
  await open({ records: [record('before', '2026-03-01')], activities: [activity] });
  await calendar();
  await change(calendarDate(), '2026-03-20');
  await act(async () => agenda()[0].click());
}

test('planned work whose draft is gone is deleted after a question, and leaves its day', async (t) => {
  await openDay(t);
  assert.ok(button('Cancel planned activity'), 'it can still be cancelled');
  await click('Delete activity');
  assert.match(dialog().textContent, /Water · Mar 20, 2026/);
  assert.doesNotMatch(dialog().textContent, /draft/);
  await confirm();
  assert.equal(dialog(), null);
  assert.deepEqual(left(), []);
  assert.equal(agenda().length, 0);
});

test('the question says when the draft is still there, and Cancel deletes nothing', async (t) => {
  await openDay(t, work('orphan', { sourceDraftId: 'spring' }));
  await click('Delete activity');
  assert.match(dialog().textContent, /can propose the work again/);
  await confirm('Cancel');
  assert.equal(dialog(), null);
  assert.deepEqual(left(), ['orphan']);
});

test('work done meanwhile is not deleted, and the question says it changed', async (t) => {
  await openDay(t);
  await click('Delete activity');
  f().activities[0].status = 'completed';
  await confirm();
  assert.ok(dialog().querySelector('[role="alert"]').textContent);
  assert.deepEqual(left(), ['orphan']);
});

for (const phone of [false, true])
  test(`the full calendar deletes it too${phone ? ', on a phone' : ''}`, async (t) => {
    at(t);
    if (phone) t.after(emulatePhone());
    await open({ records: [record('before', '2026-03-01')], activities: [work('orphan')] });
    await openCalendar();
    const opens = [...agendaEntry(/Water/).querySelectorAll('button')];
    await act(async () => opens.find((item) => item.textContent.startsWith('Open')).click());
    await settle();
    await click('Delete activity');
    await confirm();
    assert.deepEqual(left(), []);
  });

test('on a phone, the screen of a planned activity deletes it', async (t) => {
  at(t);
  t.after(emulatePhone());
  await open({ records: [record('before', '2026-03-01')], activities: [work('orphan')] });
  await click('Activities');
  await act(async () =>
    visible('button')
      .find((item) => item.textContent.startsWith('Water'))
      .click(),
  );
  await settle();
  await click('Delete activity');
  await confirm();
  assert.equal(dialog(), null);
  assert.deepEqual(left(), []);
  assert.equal(button('Delete activity'), undefined);
});

// The question before the open draft is deleted, with this work in the calendar.
async function askToDeleteDraft(activities) {
  await open({ activities });
  await editDraft();
  await draftAction('Delete draft');
  return dialog().querySelector('input[type="checkbox"]');
}

const ofDraft = (id, values) => work(id, { sourceDraftId: 'draft-a', ...values });

test('a draft takes its planned work with it unless the box is cleared', async (t) => {
  at(t);
  const activities = [
    ofDraft('one'),
    ofDraft('two'),
    ofDraft('done', { status: 'completed', completedDate: '2026-03-10' }),
    work('orphan'),
  ];
  const box = await askToDeleteDraft(activities);
  assert.equal(box.checked, true);
  assert.match(dialog().textContent, /There are 2\./);
  await confirm('Delete draft');
  assert.deepEqual(f().drafts, []);
  assert.deepEqual(left(), ['done', 'orphan']);
});

test('with the box cleared the work of a deleted draft stays in the calendar', async (t) => {
  at(t);
  const box = await askToDeleteDraft([ofDraft('one')]);
  await act(async () => box.click());
  await confirm('Delete draft');
  assert.deepEqual(f().drafts, []);
  assert.deepEqual(left(), ['one']);
});

test('a draft with nothing in the calendar is deleted without the choice', async (t) => {
  at(t);
  assert.equal(await askToDeleteDraft([work('orphan')]), null);
  await confirm('Delete draft');
  assert.deepEqual(left(), ['orphan']);
});

test('in Italian, the question says how many activities stay without the choice', async (t) => {
  at(t);
  t.after(emulatePhone());
  await open({ activities: [ofDraft('one')], locale: 'it' });
  await click('Bozze');
  await click('Vai alla bozza');
  await click('Azioni della bozza');
  await click('Elimina bozza');
  assert.match(dialog().textContent, /Elimina dal calendario anche le sue attività pianificate/);
  assert.match(dialog().textContent, /Ce n’è 1\. Senza questa scelta resta in calendario, senza più una bozza\./);
  await confirm('Elimina bozza');
  assert.deepEqual(left(), []);
});
