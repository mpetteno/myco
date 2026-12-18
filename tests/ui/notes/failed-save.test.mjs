/*
 * A note whose answer was lost: it was written, and the person sends it again. The note and
 * its request keep their ids for the same words, even from a new form, so the database
 * answers it with what it wrote and there is one note; an edit in the same form keeps the
 * note's id, so the database refuses it as changed rather than writing a second note.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, change, click, currentForm, f, open, submit } from '../../support/ui/workspace.mjs';

const text = () => currentForm().querySelector('textarea');
const noConnection = { message: 'TypeError: Failed to fetch', code: '' };

// The same photo, as the browser hands it over each time it is chosen.
const photo = () => new File(['photo'], 'tomato.png', { type: 'image/png', lastModified: 1000 });

// Chooses `file` as the note's photo.
async function pick(file) {
  const input = currentForm().querySelector('input[type="file"]:not([capture])');
  await act(async () => {
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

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

test(
  'a note with a photo whose answer was lost, written again in a new form with the same photo, is one note',
  { todo: 'red: the photo is staged at a new path (Stage 6)' },
  async () => {
    await open();
    await click('Notes');
    await writeNote('Aphids on the beans');
    await pick(photo());
    f().losing('saveNote');
    await submit();
    await click('Back to notes');
    await click('Discard and leave');
    await writeNote('Aphids on the beans');
    await pick(photo());
    await submit();
    const [first, second] = f().noteWrites;
    assert.equal(second.note.imagePath, first.note.imagePath);
    assert.equal(second.requestId, first.requestId);
    assert.equal(currentForm(), null, 'the form closed as saved');
    assert.equal(f().notes.length, 1);
  },
);

test(
  'a note that never reached the database, then edited and saved, leaves its first words to a new note',
  { todo: "red: the first words keep the saved note's id (Stage 6)" },
  async () => {
    await open();
    await click('Notes');
    await writeNote('Aphids on the beans');
    await pick(photo());
    let uploads = 0;
    f().photoUpload = () => {
      uploads += 1;
      if (uploads === 1) throw noConnection;
    };
    await submit();
    assert.equal(f().notes?.length ?? 0, 0, 'nothing was written');
    await change(text(), 'Aphids on the broad beans');
    await submit();
    assert.equal(f().notes.length, 1);
    await writeNote('Aphids on the beans');
    await pick(photo());
    await submit();
    assert.equal(currentForm(), null, 'the form closed as saved');
    assert.equal(f().notes.length, 2);
    const ids = f().noteWrites.map((write) => write.note.id);
    assert.notEqual(ids.at(-1), ids[0]);
  },
);
