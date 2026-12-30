import assert from 'node:assert/strict';
import { test } from 'node:test';

import { click, f, open } from '../../support/ui/workspace.mjs';

const note = {
  id: 'note-a',
  version: 1,
  target: { kind: 'garden' },
  observedOn: '2026-03-01',
  createdAt: '2026-03-01T08:00:00.000Z',
  body: 'Frost on the lettuce',
  category: 'observation',
  photoPath: null,
};

test('a note that fails to delete says why and stays in the list', async () => {
  await open({ notes: [structuredClone(note)] });
  await click('Notes');
  // An answer the app has no words for.
  f().failing('deleteNote', { code: 'XX000' });
  await click('Delete note');
  await click('Delete note');
  const page = document.querySelector('section[aria-label="Notes"]');
  assert.match(page.textContent, /Could not delete the note/);
  await click('Cancel');
  assert.match(page.textContent, /Frost on the lettuce/);
});

// The same words as a draft the person may no longer save: tests/ui/garden-workspace/workspace.test.mjs.
test('a note of a garden the person was removed from says the access was removed', async () => {
  await open({ notes: [structuredClone(note)] });
  await click('Notes');
  f().failing('deleteNote', { code: '42501' });
  await click('Delete note');
  await click('Delete note');
  const page = document.querySelector('section[aria-label="Notes"]');
  assert.match(page.textContent, /This is no longer available, or your access to the garden was removed\./);
});

test('a note deleted without a connection says so in the words every screen uses', async () => {
  await open({ notes: [structuredClone(note)] });
  await click('Notes');
  f().failing('deleteNote');
  await click('Delete note');
  await click('Delete note');
  const page = document.querySelector('section[aria-label="Notes"]');
  assert.match(page.textContent, /Could not connect\. Check your connection and try again\./);
});
