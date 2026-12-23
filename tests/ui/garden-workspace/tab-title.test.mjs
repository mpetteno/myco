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
  open,
  openShell,
  startAt,
  switchPage,
  switchView,
} from '../../support/ui/workspace.mjs';

const todo = 'red: the tab always says "Myco · Garden planner"';

test('the tab names the page of the garden and the garden', { todo }, async () => {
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

test('the tab follows the calendar, the notes and the catalogue, and the way back', { todo }, async () => {
  await open();
  await click('Notes');
  assert.equal(document.title, 'Notes · Garden · Myco');
  await click('Close notes');
  await openEntry('Calendar');
  assert.equal(document.title, 'Calendar · Garden · Myco');
  await clickBack('Back to garden');
  assert.equal(document.title, 'Actual state · Garden · Myco');
  await openEntry('Catalogue');
  assert.equal(document.title, 'Catalogue · Myco');
  await clickBack('Back to garden');
  assert.equal(document.title, 'Actual state · Garden · Myco');
});

test('the tab speaks the language shown', { todo }, async () => {
  await open({ locale: 'it' });
  assert.equal(document.title, 'Stato attuale · Garden · Myco');
});

test('without a garden the tab names the gardens', { todo }, async () => {
  startAt('/g/gone');
  await openShell();
  assert.equal(document.title, 'Your gardens · Myco');
});

// An entry of the app's menu.
async function openEntry(label) {
  await act(async () => document.querySelector('header button[aria-haspopup="dialog"]').click());
  await click(label);
}
