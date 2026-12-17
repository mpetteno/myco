/*
 * The browser's address says which garden is open. A garden's address opens that garden; the
 * plain address opens the garden the tab had open last, else the first, and becomes its
 * address; an address the person cannot use says so and offers their gardens.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, button, click, garden, open, openShell, startAt, visible } from '../../support/ui/workspace.mjs';

const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };
const path = () => window.location.pathname;
const title = () => visible('[data-page-header] h1')[0].textContent;
const alert = () => visible('[role="alert"]').map((line) => line.textContent);

// Chooses a garden in the open list, by the start of its row.
async function pick(name) {
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith(name));
  assert.ok(row, `No garden "${name}" in the list`);
  await act(async () => row.click());
}

test(
  "a garden's address opens that garden, whichever is first in the list",
  { todo: 'red: the garden does not come from the address yet (Stage 5)' },
  async () => {
    startAt('/g/garden-b');
    await open({ gardens: [garden, orchard] });
    assert.match(title(), /Orchard/);
    assert.equal(path(), '/g/garden-b');
  },
);

test(
  'the plain address opens the first garden and becomes its address, with no new entry',
  { todo: 'red: the garden does not come from the address yet (Stage 5)' },
  async () => {
    const entries = window.history.length;
    await open({ gardens: [garden, orchard] });
    assert.match(title(), /Garden/);
    assert.equal(path(), '/g/garden-a');
    assert.equal(window.history.length, entries);
  },
);

test(
  'what follows the garden in an address is kept when the garden opens',
  { todo: 'red: the garden does not come from the address yet (Stage 5)' },
  async () => {
    startAt('/g/garden-b/drafts');
    await open({ gardens: [garden, orchard] });
    assert.match(title(), /Orchard/);
    assert.equal(path(), '/g/garden-b/drafts');
  },
);

test(
  'the address of a garden the person cannot open says so and offers their gardens',
  { todo: 'red: the garden does not come from the address yet (Stage 5)' },
  async () => {
    startAt('/g/someone-elses');
    await openShell({ gardens: [garden, orchard] });
    assert.equal(document.querySelector('[data-garden-page]'), null, 'no other garden opens in its place');
    assert.deepEqual(alert(), ['This garden is no longer available, or your access was removed.']);
    assert.equal(path(), '/g/someone-elses', 'a reload says the same');
    await click('Choose a garden');
    await pick('Orchard');
    assert.match(title(), /Orchard/);
    assert.equal(path(), '/g/garden-b');
    assert.deepEqual(alert(), []);
  },
);

test(
  'an address the app does not have says the page does not exist and offers the gardens',
  { todo: 'red: the garden does not come from the address yet (Stage 5)' },
  async () => {
    startAt('/gardens/everything');
    await openShell({ gardens: [garden] });
    assert.equal(document.querySelector('[data-garden-page]'), null);
    assert.deepEqual(alert(), ['This page does not exist.']);
    assert.ok(button('Choose a garden'));
  },
);

test(
  'choosing another garden puts its address where the first one was',
  { todo: 'red: the garden does not come from the address yet (Stage 5)' },
  async () => {
    await open({ gardens: [garden, orchard] });
    const entries = window.history.length;
    await click('Choose garden. Current garden: Garden.');
    await pick('Orchard');
    assert.match(title(), /Orchard/);
    assert.equal(path(), '/g/garden-b');
    assert.equal(window.history.length, entries);
  },
);

test('deleting the open garden returns the address to the start', async () => {
  await open({ gardens: [garden, orchard] });
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(path(), '/');
});
