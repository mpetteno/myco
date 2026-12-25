/*
 * The garden list's line under the gardens says the last thing that failed there, a choice or
 * the list's read; Refresh, a choice and a new garden each start without it. The list opens on
 * the gardens or on the form for a new one, and stays on what it opened on while its read runs.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, button, change, click, f, garden, open, travel, visible } from '../../support/ui/workspace.mjs';

const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };
const offline = { message: 'TypeError: Failed to fetch', code: '' };
const connection = 'Could not connect. Check your connection and try again.';

const lines = () =>
  visible('dialog[open] [role="alert"]')
    .map((line) => line.textContent)
    .filter(Boolean);

const title = () => document.querySelector('dialog[open] h2')?.textContent;

// Lets the list's read and a choice answer.
async function settle() {
  for (let turn = 0; turn < 10; turn++) await act(async () => {});
}

// Chooses a garden in the open list, by the start of its row.
async function pick(name) {
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith(name));
  assert.ok(row, `No garden "${name}" in the list`);
  await act(async () => row.click());
  await settle();
}

// Refresh gardens, with the read failing when `failing`.
async function refresh(failing = false) {
  if (failing) {
    const read = Promise.reject(offline);
    read.catch(() => {});
    f().gardenListGate = read;
  }
  await click('Refresh gardens');
  await settle();
  delete f().gardenListGate;
}

async function openList() {
  await click('Choose garden. Current garden: Garden.');
  await settle();
}

test('Refresh clears a failed choice, and a failed Refresh then says its own reason', async () => {
  await open({ gardens: [garden, orchard] });
  await openList();
  f().deniedGardenId = orchard.id;
  await pick('Orchard');
  assert.deepEqual(lines(), ['This is no longer available, or your access to the garden was removed.']);
  await refresh();
  assert.deepEqual(lines(), []);
  await pick('Orchard');
  await refresh(true);
  assert.deepEqual(lines(), [connection]);
});

test('a new garden started after a failed Refresh says only what fails in its form', async () => {
  await open({ gardens: [garden, orchard] });
  await openList();
  await refresh(true);
  assert.deepEqual(lines(), [connection]);
  await click('Create another garden');
  await change(document.getElementById('new-garden-name'), 'Roof');
  await change(document.getElementById('new-garden-width'), '3');
  await change(document.getElementById('new-garden-length'), '4');
  await change(document.getElementById('garden-location-region'), 'IT-25');
  // The stand-in refuses every new garden.
  await act(async () => document.getElementById('new-garden-name').form.requestSubmit());
  await settle();
  assert.deepEqual(lines(), [connection], 'one line, the form’s own');
});

test('a list opened on its gardens stays on them when its read finds none', async () => {
  await open({ gardens: [garden] });
  f().gardens = [];
  await openList();
  assert.equal(title(), 'Your gardens');
  assert.ok(button('Refresh gardens'));
  assert.ok(button('Create another garden'));
});

// The row of a garden in the open list, by the start of its text.
const row = (name) => visible('dialog[open] button').find((item) => item.textContent.startsWith(name));

const gardenButton = () => button('Choose garden. Current garden: Garden.');

test('the known list shows at once while it is read again', async () => {
  await open({ gardens: [garden, orchard] });
  let answer;
  f().gardenListGate = new Promise((resolve) => (answer = resolve));
  await openList();
  assert.ok(row('Orchard'), 'the gardens known already');
  assert.match(document.querySelector('dialog[open]').textContent, /Refreshing gardens…/);
  await act(async () => answer([garden, { ...orchard, name: 'Shared plot' }]));
  await settle();
  assert.ok(row('Shared plot'), 'the gardens as read again');
  assert.doesNotMatch(document.querySelector('dialog[open]').textContent, /Refreshing gardens…/);
});

test('the open garden says Open now, and is the current one', async () => {
  await open({ gardens: [garden, orchard] });
  await openList();
  assert.match(row('Garden').textContent, /Open now/);
  assert.equal(row('Garden').getAttribute('aria-current'), 'true');
  assert.equal(row('Garden').hasAttribute('aria-pressed'), false);
  assert.doesNotMatch(row('Orchard').textContent, /Open now/);
  assert.equal(row('Orchard').hasAttribute('aria-current'), false);
});

test('choosing the open garden only closes the list', async () => {
  await open({ gardens: [garden, orchard] });
  const page = document.querySelector('section:is([aria-label="Actual state"], [aria-label="Drafts"])');
  await openList();
  f().gardens = [{ ...garden, name: 'Renamed elsewhere' }, orchard];
  await pick('Garden');
  assert.equal(title(), undefined);
  assert.equal(
    document.querySelector('section:is([aria-label="Actual state"], [aria-label="Drafts"])'),
    page,
    'the same page, with its Undo and its place',
  );
  assert.ok(gardenButton());
});

test('Reload this garden reads what others changed', async () => {
  await open({ gardens: [garden, orchard] });
  await openList();
  f().gardens = [{ ...garden, name: 'Renamed elsewhere' }, orchard];
  await click('Reload this garden');
  await settle();
  assert.equal(title(), undefined);
  assert.ok(button('Choose garden. Current garden: Renamed elsewhere.'));
  assert.equal(document.activeElement?.tagName, 'H1', 'the focus is on the title of the garden read again');
});

test('Create another garden moves the focus to the title of the form', async () => {
  await open({ gardens: [garden, orchard] });
  await openList();
  await act(async () => button('Create another garden').focus());
  await click('Create another garden');
  assert.equal(document.activeElement, document.querySelector('dialog[open] h2'));
  assert.equal(title(), 'Create garden');
  await click('Back to gardens');
  assert.equal(document.activeElement, document.querySelector('dialog[open] h2'));
  assert.equal(title(), 'Your gardens');
});

test('a garden opened after another was deleted has the focus on its title', async () => {
  await open({ gardens: [garden, orchard], gardenDeletions: [] });
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  await settle();
  assert.equal(title(), 'Your gardens');
  await pick('Orchard');
  assert.equal(document.activeElement.tagName, 'H1');
  assert.match(document.activeElement.closest('header').textContent, /Orchard/);
});

test('the app opens with the focus at the top of the page', async () => {
  await open({ gardens: [garden] });
  assert.equal(document.activeElement, document.body);
});

test('Back to the garden open before has the focus on its title', async () => {
  await open({ gardens: [garden, orchard] });
  await openList();
  await pick('Orchard');
  await travel(() => window.history.back());
  await settle();
  assert.equal(document.activeElement.tagName, 'H1');
  assert.match(document.activeElement.closest('header').textContent, /Garden/);
});
