/*
 * The photos of work done, up to three: chosen while the work is recorded, or added and taken away
 * from its entry in a calendar afterwards. Work is recorded with its photos or not at all.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { activity as plannedActivity, agendaEntry, openCalendar, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  button,
  calendar,
  canvasProps,
  change,
  click,
  currentForm,
  day,
  draftAction,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  openDialogs,
  record,
  submit,
  switchPage,
  switchView,
  visible,
} from '../../support/ui/workspace.mjs';

const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0', '0:0:1'] });
const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
const crop = area.pattern.crop;

const work = (values) => ({
  ...plannedActivity('water', garden.id, 'Water the beds'),
  plannedDate: day(),
  draftActivity: true,
  ...values,
});

const watered = () => work({ status: 'completed', completedDate: day() });

const offline = async () => {
  throw new TypeError('Failed to fetch');
};

const choose = (...names) =>
  act(async () => {
    const input = currentForm().querySelector('input[type="file"]:not([capture])');
    const files = (names.length ? names : ['tomato']).map(
      (name) => new File([name], `${name}.png`, { type: 'image/png' }),
    );
    Object.defineProperty(input, 'files', { configurable: true, value: files });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });

const named = (label) => visible('button').find((item) => item.getAttribute('aria-label') === label);
const press = (label) => act(async () => named(label).click());

const errors = () =>
  [...currentForm().querySelectorAll('[role="alert"]')]
    .map((line) => line.textContent)
    .filter(Boolean)
    .join(' ');

// The full calendar with this work, and its Record done dialog.
async function recordDone() {
  await open({ activities: [work()] });
  await openCalendar();
  const done = [...agendaEntry(/Water the beds/).querySelectorAll('button')];
  await act(async () => done.find((item) => item.textContent === 'Record done').click());
  await settle();
  await act(async () => currentForm().querySelector('input[type="checkbox"][required]').click());
}

test('an activity recorded with a photo shows it on its entry', async () => {
  await recordDone();
  await choose();
  await submit();
  await settle();
  assert.equal(f().activities[0].status, 'completed');
  assert.match(f().workPhotos.water[0], /^garden-a\//);
  await settle();
  assert.ok(agendaEntry(/Water the beds/).querySelector('img[alt="Photo of Water the beds"]'));
  assert.ok(named('Edit photos of Water the beds'));
});

test('an activity recorded without a photo has none, also when the photo was taken away first', async () => {
  await recordDone();
  await choose();
  await click('Remove photo');
  await submit();
  await settle();
  assert.equal(f().activities[0].status, 'completed');
  assert.equal(f().workPhotos, undefined);
  assert.ok(named('Add photo to Water the beds'));
});

test('work takes three photos, and says when more were chosen', async () => {
  await recordDone();
  await choose('tomato', 'basil');
  assert.equal(currentForm().querySelectorAll('img').length, 2);
  await choose('bean', 'pea');
  assert.equal(currentForm().querySelectorAll('img').length, 3);
  assert.match(errors(), /There is room for 3 photos\. The others were left out\./);
  assert.equal(button('Choose photo'), undefined);
  assert.equal(button('Take photo'), undefined);
  await submit();
  assert.equal(f().activities[0].status, 'planned', 'the person has not said to go on yet');
  await click('Continue without it');
  await submit();
  await settle();
  assert.equal(f().activities[0].status, 'completed');
  assert.equal(new Set(f().workPhotos.water).size, 3);
});

test('a photo that does not upload keeps the work from being recorded, and is sent again', async () => {
  await recordDone();
  await choose();
  f().photoUpload = offline;
  await submit();
  assert.match(errors(), /Could not/);
  assert.equal(f().activities[0].status, 'planned');
  f().photoUpload = undefined;
  await submit();
  await settle();
  assert.equal(f().activities[0].status, 'completed');
  assert.match(f().workPhotos.water[0], /^garden-a\//);
});

test('after a lost answer the same recording is sent again with the same photo', async () => {
  await recordDone();
  await choose();
  f().losing('recordCompletion');
  await submit();
  assert.match(errors(), /Could not connect/);
  await submit();
  await settle();
  const [first, second] = f().completionWrites;
  assert.equal(second.request, first.request);
  assert.equal(first.photoPaths.length, 1);
  assert.deepEqual(second.photoPaths, first.photoPaths);
  assert.deepEqual(f().workPhotos.water, first.photoPaths);
});

test('a refused file keeps the work from being recorded until the person chooses', async () => {
  await recordDone();
  await act(async () => {
    const input = currentForm().querySelector('input[type="file"]:not([capture])');
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['pdf'], 'plan.pdf', { type: 'application/pdf' })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await submit();
  assert.equal(f().activities[0].status, 'planned');
  await click('Continue without it');
  await submit();
  await settle();
  assert.equal(f().activities[0].status, 'completed');
});

test('a harvest is recorded with its photo', async () => {
  await open({ records: [record('plants', day(), planted)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark harvested');
  await choose();
  await submit();
  const harvest = f().records.find((item) => item.plantOutcome);
  assert.match(f().workPhotos[harvest.id][0], /^garden-a\//);
});

test('a seedbed loss is recorded with its photo', async () => {
  const sowing = {
    id: 'sowing',
    activityId: 'sowing',
    order: 1,
    date: '2026-03-01',
    notes: '',
    kind: 'seedbed_sowing',
    changes: [{ crop, sown: 6, transplanted: 0, lost: 0, discarded: 0 }],
  };
  await open({ seedbedEvents: [sowing], records: [] });
  await switchPage('actualState');
  await switchView('seedbed');
  await click('Record loss or discard');
  await change(field('Crop'), crop.id);
  await change(field('Lost'), '2');
  await choose();
  await submit();
  const loss = f().activities.find((item) => item.activityType === 'seedbed_loss');
  assert.match(f().workPhotos[loss.id][0], /^garden-a\//);
});

test('a whole draft recorded without scheduling keeps its photo', async () => {
  await open();
  await editDraft();
  await draftAction('Record this draft without scheduling');
  await act(async () => currentForm().querySelector('input[type="checkbox"][required]').click());
  await choose();
  await submit();
  assert.match(f().workPhotos[f().records.at(-1).id][0], /^garden-a\//);
});

test('a photo is added, changed and taken away from the entry in Actual state', async () => {
  await open({ activities: [watered()], records: [record('layout', day())] });
  await calendar();
  assert.ok(named('Add photo to Record layout'), 'a record no activity stands for takes a photo too');
  await press('Add photo to Water the beds');
  assert.equal(button('Save photos').disabled, true);
  await choose();
  await submit();
  await settle();
  assert.equal(openDialogs().length, 0);
  const [first] = f().workPhotos.water;
  assert.match(first, /^garden-a\//);
  assert.ok(visible('img[alt="Photo of Water the beds"]').length);

  await press('Edit photos of Water the beds');
  await choose('basil');
  await submit();
  await settle();
  assert.equal(f().workPhotos.water.length, 2);
  assert.equal(f().workPhotos.water[0], first);
  assert.ok(visible('img[alt="Photo of Water the beds (2)"]').length);

  await press('Edit photos of Water the beds');
  await press('Remove photo 1');
  assert.equal(document.activeElement, button('Remove photo'), 'the focus goes to the photo that is left');
  await click('Remove photo');
  assert.equal(document.activeElement, button('Take photo'));
  await submit();
  await settle();
  assert.deepEqual(f().workPhotos, {});
  assert.ok(named('Add photo to Water the beds'));
  assert.deepEqual(
    f().workPhotoWrites.map(({ work: of }) => of),
    Array.from({ length: 3 }, () => ({ kind: 'activity', id: 'water' })),
  );
});

test('on a phone, the photo is added from the completed activity itself', async (t) => {
  t.after(emulatePhone());
  await open({ activities: [watered()], records: [] });
  await click('Activities');
  await click('Completed');
  const row = visible('button').find((item) => item.textContent.startsWith('Water the beds'));
  await act(async () => row.click());
  await press('Add photo to Water the beds');
  await choose();
  await submit();
  await settle();
  assert.match(f().workPhotos.water[0], /^garden-a\//);
  assert.ok(visible('img[alt="Photo of Water the beds"]').length);
  assert.ok(named('Edit photos of Water the beds'));
});

test('a photo someone else changed meanwhile is not overwritten', async () => {
  await open({ activities: [watered()], records: [], workPhotos: { water: ['garden-a/first'] } });
  await calendar();
  await press('Edit photos of Water the beds');
  await choose();
  f().workPhotos = { water: ['garden-a/theirs'] };
  await submit();
  assert.equal(errors(), 'Someone else changed these photos. Close this form to see them.');
  assert.deepEqual(f().workPhotos, { water: ['garden-a/theirs'] });
});

test('work not yet done takes no photo', async () => {
  await open({ activities: [work()], records: [] });
  await calendar();
  assert.equal(named('Add photo to Water the beds'), undefined);
});

test('photos that do not load say so', async () => {
  await open({ activities: [watered()], records: [], workPhotosLoad: offline });
  await calendar();
  assert.match(visible('aside[aria-label="Calendar"]')[0].textContent, /Could not load the photo\./);
  assert.equal(named('Add photo to Water the beds'), undefined);
});
