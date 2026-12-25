/*
 * Back and Forward between two gardens, at the edges: from the catalogue kept over the open
 * garden, while the other garden is read, after that read failed, and while the open garden is
 * still saving a change. The open garden's work is never lost without asking, the screen shows
 * the garden the address names, and a move refused says why.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  canvasProps,
  click,
  editDraft,
  f,
  garden,
  inspectAction,
  move,
  open,
  record,
  travel,
  visible,
} from '../../support/ui/workspace.mjs';

const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };
const meadow = { ...garden, id: 'garden-c', name: 'Meadow' };
const path = () => window.location.pathname;

// Each garden's own record, as the work is read by garden.
const records = [
  record('existing', '2026-01-01'),
  { ...record('orchard', '2026-01-01', orchard), gardenId: orchard.id },
];

const alert = () =>
  visible('[role="alert"]')
    .map((line) => line.textContent)
    .filter(Boolean);

const screen = () => visible('[data-workspace-screen]').at(-1).dataset.workspaceScreen;
const opened = (name) => !!button(`Choose garden. Current garden: ${name}.`);
const correcting = () => !!button('Save correction');
const offline = { message: 'TypeError: Failed to fetch', code: '' };

// Goes to a screen from the app menu.
async function goTo(name) {
  await click('Menu');
  await click(name);
}

// Chooses a garden in the open list, by the start of its row.
async function pick(name) {
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith(name));
  assert.ok(row, `No garden "${name}" in the list`);
  await act(async () => row.click());
}

// Lets the page take turns until `done`, or 30 turns: a held move, its return and a read each take some.
async function until(done) {
  for (let turn = 0; turn < 30 && !done(); turn++) await act(() => new Promise((resolve) => setTimeout(resolve, 1)));
}

// Makes every list read fail, until the test deletes it.
function failListReads() {
  Object.defineProperty(f(), 'gardenListGate', {
    configurable: true,
    enumerable: true,
    get() {
      const read = Promise.reject(offline);
      read.catch(() => {});
      return read;
    },
  });
}

// Garden, then Orchard chosen from the list, with a correction moved in Orchard.
async function correctingOrchard() {
  await open({ gardens: [garden, orchard], records });
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  await inspectAction('Correct record');
  await move(125);
  assert.ok(correcting());
}

test("from the catalogue over a garden, Back to another garden's entry shows the open garden again, with its correction", async () => {
  await correctingOrchard();
  await goTo('Catalogue');
  const catalogueEntry = window.history.state.mycoIndex;
  await travel(() => window.history.go(-2));
  await until(() => screen() === 'gardens' && window.history.state.mycoIndex === catalogueEntry);
  assert.equal(screen(), 'gardens');
  assert.equal(window.history.state.mycoIndex, catalogueEntry, "on the catalogue's entry");
  assert.match(path(), /^\/g\/garden-b/);
  assert.ok(correcting(), 'the correction stays');
  assert.equal(canvasProps('garden').beds[0].xCm, 125);
});

test("the catalogue's Back with another garden's entry behind it shows the open garden, with its correction", async () => {
  await open({ gardens: [garden, orchard], records });
  await goTo('Catalogue');
  await goTo('Gardens');
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  await inspectAction('Correct record');
  await move(125);
  // The catalogue's entry, which was reached from Garden.
  await travel(() => window.history.go(-2));
  await until(() => screen() === 'catalogue');
  assert.equal(screen(), 'catalogue');
  // It takes the catalogue's entry, so no Back of the browser is made.
  await click('Back to garden');
  await until(() => screen() === 'gardens');
  assert.match(path(), /^\/g\/garden-b/);
  assert.ok(correcting(), 'the correction stays');
  assert.equal(canvasProps('garden').beds[0].xCm, 125);
});

test('a garden chosen while Back reads the other one stays open when that read answers', async () => {
  await open({ gardens: [garden, orchard, meadow] });
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  await click('Choose garden. Current garden: Orchard.');
  await until(() => visible('dialog[open] button').some((item) => item.textContent.startsWith('Meadow')));
  let release;
  f().gardenListGate = new Promise((resolve) => (release = resolve));
  await travel(() => window.history.back());
  await until(() => path() === '/g/garden-a');
  await pick('Meadow');
  await until(() => opened('Meadow'));
  await act(async () => release(structuredClone([garden, orchard, meadow])));
  delete f().gardenListGate;
  await until(() => !opened('Meadow'));
  assert.equal(path(), '/g/garden-c');
  assert.ok(opened('Meadow'), 'the garden chosen stays open');
});

test("while Back opens another garden's calendar, the garden left is no longer open: the menu's Gardens stays on that address", async () => {
  await open({ gardens: [garden, orchard] });
  await goTo('Calendar');
  await goTo('Gardens');
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  failListReads();
  await travel(() => window.history.go(-2));
  await until(() => path() === '/g/garden-a/calendar' && alert().length > 0);
  assert.deepEqual(alert(), ['Could not connect. Check your connection and try again.']);
  delete f().gardenListGate;
  await goTo('Gardens');
  await until(() => opened('Orchard'));
  assert.equal(path(), '/g/garden-a/calendar', 'as on a reload of that address');
  assert.ok(!opened('Orchard'), 'the garden left does not open again');
});

test('after Back to another garden whose read failed, a garden chosen from the list opens', async () => {
  await open({ gardens: [garden, orchard] });
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  await click('Choose garden. Current garden: Orchard.');
  failListReads();
  await travel(() => window.history.back());
  await until(() => alert().length > 0);
  delete f().gardenListGate;
  await pick('Garden');
  await until(() => opened('Garden'));
  assert.equal(path(), '/g/garden-a');
  assert.ok(opened('Garden'));
  assert.ok(visible('section:is([aria-label="Actual state"], [aria-label="Drafts"])')[0], "the garden's page shows");
  assert.deepEqual(alert(), []);
});

test('Back to another garden while the open one is still saving a change says to try again', async () => {
  await open({ gardens: [garden, orchard] });
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  await editDraft();
  let release;
  f().draftSave = () => new Promise((resolve) => (release = resolve));
  await move(75);
  // The menu's Calendar saves the draft first: that save is the change still running.
  await goTo('Calendar');
  const editing = path();
  await travel(() => window.history.back());
  await until(() => path() === editing && alert().length > 0);
  assert.equal(path(), editing);
  // The workspace's error, which offers to read everything again as each of its errors does.
  assert.match(alert().join(), /^Another change is still being saved\. Try again in a moment\./);
  delete f().draftSave;
  await act(async () => release());
});
