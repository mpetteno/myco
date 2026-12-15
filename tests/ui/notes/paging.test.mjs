/*
 * The notes list read a page at a time: Load more, and the list read again after a delete
 * keeps as many notes as were shown.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { change, click, currentForm, emulatePhone, open, submit } from '../../support/ui/workspace.mjs';

// Five notes, one a day, newest last.
const notes = [1, 2, 3, 4, 5].map((day) => ({
  id: `note-${day}`,
  revision: 1,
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

test(
  'on a computer, notes opened on a new note keep the loaded notes after a delete',
  { todo: 'red: the list behind a form is not kept when the notes opened on a new note (Stage 2)' },
  async () => {
    await open({ notes: structuredClone(notes), notesPageSize: 2 });
    await click('Add note');
    await change(currentForm().querySelector('textarea'), 'Note of day 6');
    await submit();
    await click('Load more');
    assert.deepEqual(shown(), ['Note of day 6', 'Note of day 5', 'Note of day 4', 'Note of day 3']);
    await click('Delete note');
    await click('Delete note');
    assert.deepEqual(shown(), ['Note of day 5', 'Note of day 4', 'Note of day 3', 'Note of day 2']);
  },
);
