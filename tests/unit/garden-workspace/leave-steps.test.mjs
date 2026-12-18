/*
 * The leave rules of the garden workspace, leaveSteps in src/features/garden-workspace/utils/workspaceModel.ts:
 * for each move that leaves something, what is asked or done first and in which order. The changed forms
 * (the shared prompt), the open dialog closed, the correction given up (asked when it has changes),
 * Actual state shown under the calendar, the open draft saved, and the move itself.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

after(cleanupModules);

const red = { todo: 'red: the leave rules are written in each move (Stage 6)' };

let loading;

// Loaded inside each test: until the rules exist, each test fails on its own.
const load = () => (loading ??= loadModule('src/features/garden-workspace/utils/workspaceModel.ts', 'leave-steps'));

const neither = { dialog: false, correction: false };
const dialog = { dialog: true, correction: false };
const correction = { dialog: false, correction: true };
const both = { dialog: true, correction: true };

async function rows(move) {
  const { leaveSteps } = await load();
  return [neither, dialog, correction, both].map((situation) => leaveSteps(move, situation));
}

test('Actual state gives up a correction first, else closes the dialog', red, async () => {
  assert.deepEqual(await rows('inspectPage'), [
    ['move'],
    ['forms', 'dialog', 'move'],
    ['forms', 'correction', 'move'],
    ['forms', 'correction', 'move'],
  ]);
});

test('the drafts page closes the dialog and keeps the correction, which it edits', red, async () => {
  assert.deepEqual(await rows('draftsPage'), [
    ['move'],
    ['forms', 'dialog', 'move'],
    ['move'],
    ['forms', 'dialog', 'move'],
  ]);
});

test(
  "the phone's Back from a draft closes the dialog and stays, else gives up the correction or saves the draft",
  red,
  async () => {
    assert.deepEqual(await rows('phoneRecap'), [
      ['forms', 'saveDraft', 'move'],
      ['forms', 'dialog'],
      ['forms', 'correction', 'move'],
      ['forms', 'dialog'],
    ]);
  },
);

test('the gardens list saves the open draft, then gives up the correction', red, async () => {
  assert.deepEqual(await rows('gardens'), [
    ['forms', 'saveDraft', 'move'],
    ['forms', 'saveDraft', 'move'],
    ['forms', 'saveDraft', 'correction', 'move'],
    ['forms', 'saveDraft', 'correction', 'move'],
  ]);
});

test(
  "the menu's Calendar gives up the correction for Actual state, then saves the draft and closes the dialog",
  red,
  async () => {
    const fromMenu = ['saveDraft', 'dialog', 'move'];
    const correcting = ['forms', 'correction', 'actualState', 'saveDraft', 'dialog', 'move'];
    assert.deepEqual(await rows('calendar'), [fromMenu, fromMenu, correcting, correcting]);
  },
);

test('a new draft or correction from a selection gives up the correction first', red, async () => {
  assert.deepEqual(await rows('newDraft'), [
    ['move'],
    ['move'],
    ['forms', 'correction', 'move'],
    ['forms', 'correction', 'move'],
  ]);
});

test('closing the correction editor gives it up and shows Actual state', red, async () => {
  const closing = ['forms', 'correction', 'actualState'];
  assert.deepEqual(await rows('correctionClosed'), [closing, closing, closing, closing]);
});

test(
  "the browser's move to the calendar gives up the correction as the menu's does; the forms were asked already",
  red,
  async () => {
    assert.deepEqual(await rows('browserCalendar'), [
      ['move'],
      ['move'],
      ['correction', 'actualState', 'move'],
      ['correction', 'actualState', 'move'],
    ]);
  },
);
