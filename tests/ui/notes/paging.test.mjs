/*
 * The notes list read a page at a time: Load more, and the list read again after a delete
 * keeps as many notes as were shown.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  change,
  click,
  currentForm,
  emulatePhone,
  f,
  open,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

// Five notes, one a day, newest last.
const notes = [1, 2, 3, 4, 5].map((day) => ({
  id: `note-${day}`,
  version: 1,
  target: { kind: 'garden' },
  date: `2026-03-0${day}`,
  createdAt: `2026-03-0${day}T08:00:00.000Z`,
  body: `Note of day ${day}`,
  category: 'observation',
  imagePath: null,
}));

const shown = () =>
  [...document.querySelectorAll('[data-notes-page] article')].map(
    (item) => item.textContent.match(/Note of day \d/)[0],
  );

test('Load more adds the next page of older notes', async () => {
  await open({ notes: structuredClone(notes), notesPageSize: 2 });
  await click('Notes');
  await click('Load more');
  assert.deepEqual(shown(), ['Note of day 5', 'Note of day 4', 'Note of day 3', 'Note of day 2']);
});

// Loads two pages of notes, then deletes the newest.
async function deleteAfterLoadMore() {
  await open({ notes: structuredClone(notes), notesPageSize: 2 });
  await click('Notes');
  await click('Load more');
  await click('Delete note');
  await click('Delete note');
}

test('on a phone, the list read again after a delete keeps the notes that were loaded', async () => {
  const restore = emulatePhone();
  try {
    await deleteAfterLoadMore();
    assert.deepEqual(shown(), ['Note of day 4', 'Note of day 3', 'Note of day 2', 'Note of day 1']);
  } finally {
    restore();
  }
});

test('on a computer, the list read again after a delete keeps the notes that were loaded', async () => {
  await deleteAfterLoadMore();
  assert.deepEqual(shown(), ['Note of day 4', 'Note of day 3', 'Note of day 2', 'Note of day 1']);
});

test('on a computer, notes opened on a new note keep the loaded notes after a delete', async () => {
  await open({ notes: structuredClone(notes), notesPageSize: 2 });
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'Note of day 6');
  await submit();
  await click('Load more');
  assert.deepEqual(shown(), ['Note of day 6', 'Note of day 5', 'Note of day 4', 'Note of day 3']);
  await click('Delete note');
  await click('Delete note');
  assert.deepEqual(shown(), ['Note of day 5', 'Note of day 4', 'Note of day 3', 'Note of day 2']);
});

const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

const statusLines = () =>
  visible('[data-notes-page] [role="status"], [data-notes-page] [role="alert"]').map((item) => item.textContent);

const loudFocusRead = { todo: 'red: a failed read on a focus shows its error over the notes shown (Stage 6)' };

test('a read of the notes the store makes on a focus fails quietly while notes are shown', loudFocusRead, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date() });
  await open({ notes: structuredClone(notes), notesPageSize: 2 });
  await click('Notes');
  f().failing('listNotes');
  t.mock.timers.setTime(Date.now() + 61_000);
  await focusWindow();
  assert.deepEqual(shown(), ['Note of day 5', 'Note of day 4']);
  assert.deepEqual(statusLines(), []);
  assert.ok(button('Load more'));
});

test('a refresh of the notes that fails says so under the notes shown', async () => {
  await open({ notes: structuredClone(notes), notesPageSize: 2 });
  await click('Notes');
  f().failing('listNotes');
  await click('Refresh notes');
  assert.deepEqual(shown(), ['Note of day 5', 'Note of day 4']);
  assert.match(statusLines().join(' '), /Could not connect/);
});

test('Load more that fails says so, and tries the same page again', async () => {
  await open({ notes: structuredClone(notes), notesPageSize: 2 });
  await click('Notes');
  f().failing('listNotes');
  await click('Load more');
  assert.match(statusLines().join(' '), /Could not connect/);
  f().notesLoad = undefined;
  // The list's own button, under the notes, after the one beside the filters.
  const retry = visible('[data-notes-page] button')
    .filter((item) => item.textContent === 'Refresh notes')
    .at(-1);
  await act(async () => retry.click());
  assert.deepEqual(shown(), ['Note of day 5', 'Note of day 4', 'Note of day 3', 'Note of day 2']);
});

const readBehindCatalogue = { todo: 'red: the notes tab is read on a focus behind the catalogue (Stage 6)' };

test('on a phone, the notes tab behind the catalogue is not read on a focus', readBehindCatalogue, async (t) => {
  const restore = emulatePhone();
  try {
    t.mock.timers.enable({ apis: ['Date'], now: new Date() });
    await open({ notes: structuredClone(notes) });
    await click('Notes');
    const reads = f().noteQueries.length;
    await click('More');
    await act(async () =>
      [...document.querySelectorAll('dialog[open] button')]
        .find((item) => item.textContent.trim() === 'Catalogue')
        .click(),
    );
    t.mock.timers.setTime(Date.now() + 61_000);
    await focusWindow();
    assert.equal(f().noteQueries.length, reads);
  } finally {
    restore();
  }
});

test('a delete whose list then fails to read says so under the notes shown', async () => {
  await open({ notes: structuredClone(notes), notesPageSize: 2 });
  await click('Notes');
  await click('Delete note');
  f().failing('listNotes');
  await click('Delete note');
  assert.deepEqual(shown(), ['Note of day 5', 'Note of day 4']);
  assert.match(statusLines().join(' '), /Could not connect/);
});
