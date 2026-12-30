/*
 * The phone's Back: the Android button or gesture, the iPhone's swipe and Safari's arrow. On a
 * phone it does what the arrow at the top of the screen does, one step at a time, and closes an
 * open window; with something half typed it asks. On a computer it goes between addresses only.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  change,
  click,
  day,
  documentOf,
  draft,
  emulatePhone,
  escape,
  field,
  garden,
  open,
  openDialogs,
  settled,
  startAt,
  travel,
  visible,
} from '../../support/ui/workspace.mjs';

const heading = () => visible('h1')[0]?.textContent;
const path = () => window.location.pathname;

const activity = {
  id: 'phone-activity',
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
  workItems: [],
  status: 'planned',
  version: 1,
  order: 1,
  plannedSnapshot: documentOf(garden),
};

// Presses the phone's Back and waits until the app has answered it.
async function back() {
  await settled();
  await travel(() => window.history.back());
  await settled();
}

// Opens the garden on a phone, with the catalogue's page before it: a Back that leaves the garden shows there.
async function openPhone(t, options) {
  t.after(emulatePhone());
  startAt('/catalogue');
  window.history.pushState(null, '', '/g/garden-a');
  await open(options);
}

const named = (start) => visible('button').find((item) => item.textContent.trim().startsWith(start));
const press = (start) => act(async () => named(start).click());

test('Back goes from the map of a bed to the bed, then to the recap', async (t) => {
  await openPhone(t);
  await click('Herbs');
  await click('View bed map');
  assert.ok(button('Back to recap'));
  assert.equal(button('View bed map'), undefined);
  await back();
  assert.equal(path(), '/g/garden-a');
  assert.equal(heading(), 'Herbs');
  assert.ok(button('View bed map'));
  await back();
  assert.equal(heading(), garden.name);
  await back();
  assert.equal(path(), '/catalogue', 'from the recap Back leaves the garden, as before');
});

test('Back goes from an activity to Activities, then to the recap', async (t) => {
  await openPhone(t, { activities: [activity] });
  await click('Activities');
  await press(activity.title);
  assert.equal(heading(), activity.title);
  await back();
  assert.equal(heading(), 'Activities');
  await back();
  assert.equal(heading(), garden.name);
  assert.equal(path(), '/g/garden-a');
});

test('Back goes from the planner to the draft, then to the recap', async (t) => {
  await openPhone(t, { drafts: [draft()] });
  await click('Drafts');
  await click('Go to draft');
  assert.equal(path(), '/g/garden-a/drafts/draft-a');
  await click('Plan draft');
  assert.equal(heading(), 'Plan draft');
  await back();
  assert.equal(heading(), 'Spring');
  assert.equal(path(), '/g/garden-a/drafts/draft-a');
  await back();
  assert.equal(heading(), garden.name);
  assert.equal(path(), '/g/garden-a');
});

test('Back closes an open window and stays on the page', async (t) => {
  await openPhone(t);
  for (const [opens, title] of [
    ['Menu', 'Menu'],
    ['Garden settings', 'Garden settings'],
  ]) {
    await click(opens);
    assert.deepEqual(openDialogs(), [title]);
    await back();
    assert.deepEqual(openDialogs(), []);
    assert.equal(path(), '/g/garden-a');
  }
  // The menu gives its place to Account: one Back closes that.
  await click('Menu');
  await click('Help');
  await back();
  assert.deepEqual(openDialogs(), []);
  assert.equal(heading(), garden.name);
});

test('Back goes from a page of a window to the window, then closes it', async (t) => {
  await openPhone(t);
  await click('Garden settings');
  await click('Rename garden');
  assert.deepEqual(openDialogs(), ['Rename garden']);
  await back();
  assert.deepEqual(openDialogs(), ['Garden settings']);
  await back();
  assert.deepEqual(openDialogs(), []);
  assert.equal(path(), '/g/garden-a');
});

const typedName = () => document.querySelector('dialog[open] input[id$="garden-identity-name"]');

// On a phone, a new name half typed for the garden, and Back pressed.
async function backOverHalfTyped(t) {
  await openPhone(t);
  await click('Garden settings');
  await click('Rename garden');
  await change(typedName(), 'Orchard');
  await back();
}

test('with something half typed Back asks', async (t) => {
  await backOverHalfTyped(t);
  assert.deepEqual(openDialogs(), ['Rename garden', 'Unsaved changes']);
});

test('a second Back, on the question of the first, stays with what was typed', async (t) => {
  await backOverHalfTyped(t);
  await back();
  assert.deepEqual(openDialogs(), ['Rename garden']);
  assert.equal(typedName().value, 'Orchard');
});

test('Discard and leave, asked by Back, goes back one step', async (t) => {
  await backOverHalfTyped(t);
  await click('Discard and leave');
  await settled();
  assert.deepEqual(openDialogs(), ['Garden settings']);
  assert.equal(path(), '/g/garden-a');
});

test('Back goes from the notes of a bed to the bed', async (t) => {
  await openPhone(t);
  await click('Herbs');
  await click('View notes');
  assert.ok(button('Back to bed'));
  await back();
  assert.equal(heading(), 'Herbs');
});

test('Back goes from a new note without changes to where it was opened', async (t) => {
  await openPhone(t);
  await click('Herbs');
  await click('Add note');
  assert.ok(field('Note'));
  await back();
  assert.equal(heading(), 'Herbs');
  await back();
  assert.equal(heading(), garden.name);
});

test('the catalogue leads back one step at a time, and the bed left open is there again', async (t) => {
  await openPhone(t);
  await click('Herbs');
  await settled();
  await click('Menu');
  await click('Catalogue');
  await settled();
  assert.equal(path(), '/catalogue');
  await click('Menu');
  await back();
  assert.equal(path(), '/catalogue');
  assert.deepEqual(openDialogs(), []);
  await back();
  assert.equal(heading(), 'Herbs');
  await back();
  assert.equal(heading(), garden.name);
  assert.equal(path(), '/g/garden-a');
});

// Chrome on Android asks an open window to close on Back, before the history: a `cancel`, or only
// a `close` when the person has not touched the page since the last one.
test("Back that Android gives to the window itself does what the window's arrow does", async (t) => {
  await openPhone(t);
  await click('Garden settings');
  await click('Rename garden');
  await escape();
  assert.deepEqual(openDialogs(), ['Garden settings']);
  await click('Rename garden');
  await act(async () => document.querySelector('dialog[open]').close());
  await settled();
  assert.deepEqual(openDialogs(), ['Garden settings']);
  await escape();
  assert.deepEqual(openDialogs(), []);
});

test('on a computer Back goes between addresses only: a window adds no entry', async () => {
  startAt('/catalogue');
  window.history.pushState(null, '', '/g/garden-a');
  await open();
  const entries = window.history.length;
  await click('Menu');
  await settled();
  assert.equal(window.history.length, entries);
  await travel(() => window.history.back());
  assert.equal(path(), '/catalogue');
});

test('Forward opens again the catalogue that Back left', async (t) => {
  await openPhone(t);
  await click('Menu');
  await settled();
  await click('Catalogue');
  await back();
  assert.equal(path(), '/g/garden-a');
  await travel(() => window.history.forward());
  await settled();
  assert.equal(path(), '/catalogue');
});
