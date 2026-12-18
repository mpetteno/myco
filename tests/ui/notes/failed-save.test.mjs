/*
 * A note whose answer was lost: it was written, and the person sends it again. The note and
 * its request keep their ids for the same words, even from a new form, so the database
 * answers it with what it wrote and there is one note; an edit in the same form keeps the
 * note's id, so the database refuses it as changed rather than writing a second note.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { change, click, currentForm, f, open, submit } from '../../support/ui/workspace.mjs';

const text = () => currentForm().querySelector('textarea');

// Opens a new note on the Notes page and writes `words` in it.
async function writeNote(words) {
  await click('Add note');
  await change(text(), words);
}

test('a note whose answer was lost, its form closed and the same note written again, is one note', async () => {
  await open();
  await click('Notes');
  await writeNote('Aphids on the beans');
  f().losing('saveNote');
  await submit();
  assert.ok(currentForm(), 'the form stays open');
  assert.equal(f().notes.length, 1, 'the note was written');
  await click('Back to notes');
  await click('Discard and leave');
  await writeNote('Aphids on the beans');
  await submit();
  const [first, second] = f().noteWrites;
  assert.equal(second.note.id, first.note.id);
  assert.equal(second.requestId, first.requestId);
  assert.equal(f().notes.length, 1);
});

test('a note whose answer was lost, edited and the edit undone, sends the same request again', async () => {
  await open();
  await click('Notes');
  await writeNote('Aphids on the beans');
  f().losing('saveNote');
  await submit();
  await change(text(), 'Aphids on the beans!');
  await change(text(), 'Aphids on the beans');
  await submit();
  const [first, second] = f().noteWrites;
  assert.equal(second.note.id, first.note.id);
  assert.equal(second.requestId, first.requestId);
  assert.equal(f().notes.length, 1);
});

test('a note whose answer was lost and then edited stays the same note, sent as a new request', async () => {
  await open();
  await click('Notes');
  await writeNote('Aphids on the beans');
  f().losing('saveNote');
  await submit();
  await change(text(), 'Aphids on the broad beans');
  await submit();
  const [first, second] = f().noteWrites;
  assert.equal(second.note.id, first.note.id);
  assert.notEqual(second.requestId, first.requestId);
  assert.equal(second.note.body, 'Aphids on the broad beans');
});
