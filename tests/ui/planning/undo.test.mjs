/*
 * Undoing completed work from the plan of its draft: what the question says, what is left after it,
 * and what stops it.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  click,
  currentForm,
  draft,
  editDraft,
  emulatePhone,
  f,
  garden,
  open,
  record,
} from '../../support/ui/workspace.mjs';

const work = (values) => ({
  id: 'weed',
  bedId: garden.beds[0].id,
  status: 'completed',
  gardenId: garden.id,
  sourceDraftId: 'draft-a',
  plannedSourceVersion: 1,
  activityType: 'care',
  title: 'Weed',
  notes: '',
  version: 2,
  order: 1,
  plannedDate: '2026-03-08',
  completedDate: '2026-03-10',
  ...values,
});

const planted = (values = {}) => ({
  drafts: [draft('draft-a', 'Spring', garden)],
  activities: [work()],
  records: [record('before', '2026-03-01')],
  ...values,
});

async function openPlan(t, fixture = planted()) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-12T10:00:00Z') });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
}

const dialog = () => document.querySelector('dialog[open]');

const confirmUndo = async () => {
  const [confirm] = [...dialog().querySelectorAll('button')].filter((item) => item.textContent === 'Undo activity');
  await act(async () => confirm.click());
};

// Weeding done with a note and two photos.
const withNoteAndPhotos = () =>
  planted({
    activities: [work({ completedNotes: 'Dry soil' })],
    workPhotos: { weed: ['garden-a/one', 'garden-a/two'] },
  });

test('the question before an undo names the work, the day it was done and what goes with it', async (t) => {
  await openPlan(t, withNoteAndPhotos());
  assert.ok(document.querySelector('[aria-label="Enter what was spread: Weed"]'), 'care of a bed can feed it');
  await click('Undo activity');
  assert.match(dialog().textContent, /Weed · Mar 10, 2026/, 'the day it was done, not the day planned');
  assert.match(dialog().textContent, /leaves that day and every later record.*find it again in the work to do/);
  assert.match(dialog().textContent, /Its photos are deleted too\. The note written/);
});

test('Keep it done closes the question and undoes nothing', async (t) => {
  await openPlan(t, withNoteAndPhotos());
  await click('Undo activity');
  await click('Keep it done');
  assert.equal(dialog(), null);
  assert.equal(f().undoWrites, undefined);
});

test('care undone from the plan is work to do again, with the records of the garden as they were', async (t) => {
  await openPlan(t, withNoteAndPhotos());
  await click('Undo activity');
  await confirmUndo();
  assert.equal(dialog(), null);
  assert.deepEqual(
    f().undoWrites.map(({ id, version }) => [id, version]),
    [['weed', 2]],
  );
  assert.deepEqual(
    f().activities.map(({ id, status, completedDate }) => [id, status, completedDate]),
    [['weed', 'planned', undefined]],
    'care records nothing of the garden: it is work to do again',
  );
  assert.deepEqual(
    f().records.map(({ id }) => id),
    ['before'],
  );
  assert.match(currentForm().textContent, /“Weed” was undone: find it again in the work to do/);
});

test('without photos or notes the question does not speak of them', async (t) => {
  await openPlan(t);
  await click('Undo activity');
  assert.doesNotMatch(dialog().textContent, /photo|note/i);
});

test('work that later work depends on stays done, and the question says which to take away first', async (t) => {
  await openPlan(t);
  await click('Undo activity');
  f().failing('undo', { code: 'P4527', details: JSON.stringify({ title: 'Harvest', date: '2026-03-11' }) });
  await confirmUndo();
  assert.match(dialog().querySelector('[role="alert"]').textContent, /first take away “Harvest” \(Mar 11, 2026\)/);
  assert.equal(f().activities[0].status, 'completed');
});

test('work changed elsewhere since is not undone', async (t) => {
  await openPlan(t);
  await click('Undo activity');
  f().activities[0].version = 3;
  await confirmUndo();
  assert.ok(dialog().querySelector('[role="alert"]').textContent);
  assert.equal(f().activities[0].status, 'completed');
});

test('it is in Italian, on a phone too', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-12T10:00:00Z') });
  await open({ ...planted(), locale: 'it' });
  await click('Bozze');
  await click('Vai alla bozza');
  await click('Pianifica bozza');
  await click('Annulla attività');
  assert.match(dialog().textContent, /Weed · 10 mar 2026.*Sparisce da quel giorno.*La ritrovi fra i lavori da fare/);
  await click('Lascia com’è');
  assert.equal(dialog(), null);
});
