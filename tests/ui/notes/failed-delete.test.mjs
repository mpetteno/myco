import assert from 'node:assert/strict';
import { test } from 'node:test';

import { click, f, open } from '../../support/ui/workspace.mjs';

const note = {
  id: 'note-a',
  revision: 1,
  target: { kind: 'garden' },
  date: '2026-03-01',
  createdAt: '2026-03-01T08:00:00.000Z',
  body: 'Frost on the lettuce',
  category: 'observation',
  imagePath: null,
};

test('a note that fails to delete says why and stays in the list', async () => {
  await open({ notes: [structuredClone(note)] });
  await click('Notes');
  f().failing('deleteNote');
  await click('Delete note');
  await click('Delete note');
  const page = document.querySelector('[data-notes-page]');
  assert.match(page.textContent, /Could not delete the note/);
  await click('Cancel');
  assert.match(page.textContent, /Frost on the lettuce/);
});
