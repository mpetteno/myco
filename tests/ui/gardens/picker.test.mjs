/*
 * The garden list's line under the gardens says the last thing that failed there, a choice or
 * the list's read; Refresh, a choice and a new garden each start without it. The list opens on
 * the gardens or on the form for a new one, and stays on what it opened on while its read runs.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, button, change, click, f, garden, open, visible } from '../../support/ui/workspace.mjs';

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

test(
  'Refresh clears a failed choice, and a failed Refresh then says its own reason',
  { todo: 'red: the picker says the last failure (Stage 6)' },
  async () => {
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
  },
);

test(
  'a new garden started after a failed Refresh says only what fails in its form',
  { todo: 'red: the picker says the last failure (Stage 6)' },
  async () => {
    await open({ gardens: [garden, orchard] });
    await openList();
    await refresh(true);
    assert.deepEqual(lines(), [connection]);
    await click('Create another garden');
    await change(document.getElementById('new-garden-name'), 'Roof');
    await change(document.getElementById('new-garden-width'), '300');
    await change(document.getElementById('new-garden-length'), '400');
    await change(document.getElementById('garden-location-region'), 'IT-25');
    // The stand-in refuses every new garden.
    await act(async () => document.getElementById('new-garden-name').form.requestSubmit());
    await settle();
    assert.deepEqual(lines(), [connection], 'one line, the form’s own');
  },
);

test(
  'a list opened on its gardens stays on them when its read finds none',
  { todo: 'red: the picker opens on what it was opened on (Stage 6)' },
  async () => {
    await open({ gardens: [garden] });
    f().gardens = [];
    await openList();
    assert.equal(title(), 'Your gardens');
    assert.ok(button('Refresh gardens'));
    assert.ok(button('Create another garden'));
  },
);
