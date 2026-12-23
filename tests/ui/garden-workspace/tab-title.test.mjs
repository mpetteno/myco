/*
 * The title of the browser's tab: the screen, the garden and Myco, in the language shown.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  click,
  clickBack,
  editDraft,
  emulatePhone,
  open,
  openShell,
  startAt,
  switchPage,
  switchView,
  travel,
} from '../../support/ui/workspace.mjs';

test('the tab names the page of the garden and the garden', async () => {
  await open();
  assert.equal(document.title, 'Actual state · Garden · Myco');
  await switchView('seedbed');
  assert.equal(document.title, 'Seedbed · Garden · Myco');
  await switchPage('drafts');
  assert.equal(document.title, 'Drafts · Garden · Myco');
  await editDraft();
  assert.equal(document.title, 'Spring · Garden · Myco');
  await click('Plan draft');
  assert.equal(document.title, 'Plan draft · Garden · Myco');
});

test('the tab follows the calendar, the notes and the catalogue, and the way back', async () => {
  await open();
  await click('Notes');
  assert.equal(document.title, 'Notes · Garden · Myco');
  await click('Back to garden');
  await openEntry('Calendar');
  assert.equal(document.title, 'Calendar · Garden · Myco');
  await clickBack('Back to garden');
  assert.equal(document.title, 'Actual state · Garden · Myco');
  await openEntry('Catalogue');
  assert.equal(document.title, 'Catalogue · Myco');
  await clickBack('Back to garden');
  assert.equal(document.title, 'Actual state · Garden · Myco');
});

test('the tab speaks the language shown', async () => {
  await open({ locale: 'it' });
  assert.equal(document.title, 'Stato attuale · Garden · Myco');
});

test('without a garden the tab names the gardens', async () => {
  startAt('/g/gone');
  await openShell();
  assert.equal(document.title, 'Your gardens · Myco');
});

// An entry of the app's menu.
async function openEntry(label) {
  await click('Menu');
  await click(label);
}

test(
  'on a phone the tab follows the bar at the bottom and what opens over it',
  { todo: 'red: the tab stays on Actual state' },
  async (t) => {
    t.after(emulatePhone());
    await open();
    assert.equal(document.title, 'Actual state · Garden · Myco');
    await click('Activities');
    assert.equal(document.title, 'Activities · Garden · Myco');
    await click('Notes');
    assert.equal(document.title, 'Notes · Garden · Myco');
    await click('Recap');
    assert.equal(document.title, 'Actual state · Garden · Myco');
    await click('Herbs');
    assert.equal(document.title, 'Herbs · Garden · Myco');
  },
);

test(
  'on a phone the tab is the recap again after the seedbed',
  { todo: 'red: the tab stays on Seedbed' },
  async (t) => {
    t.after(emulatePhone());
    await open();
    await click('Seedbed');
    assert.equal(document.title, 'Seedbed · Garden · Myco');
    await click('Back to recap');
    assert.equal(document.title, 'Actual state · Garden · Myco');
  },
);

test(
  'the calendar reached with Forward names the tab, over the notes opened meanwhile',
  { todo: 'red: the tab says Notes' },
  async () => {
    await open();
    await openEntry('Calendar');
    await travel(() => window.history.back());
    await click('Notes');
    await travel(() => window.history.forward());
    await act(async () => {});
    assert.equal(document.title, 'Calendar · Garden · Myco');
  },
);
