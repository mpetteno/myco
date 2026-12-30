/*
 * Deleting a garden that changed in another session: the refusal offers Reload in place of
 * Delete, and the garden read again can then be deleted.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { refusal } from '../../support/stand-ins/fixture.ts';
import { button, click, f, open } from '../../support/ui/workspace.mjs';

// Opens the garden, which another session then changes, and asks to delete it.
async function deleteChangedGarden() {
  await open({
    gardenDeletions: [],
    gardenDelete: () => {
      throw refusal('40001');
    },
  });
  f().gardens = f().gardens.map((item) => ({ ...item, version: item.version + 1 }));
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
}

test('a delete refused because the garden changed says so', async () => {
  await deleteChangedGarden();
  assert.match(document.querySelector('[role="alert"]').textContent, /Someone changed this\. Reload and try again\./);
});

test('a delete refused because the garden changed offers Reload and no second delete', async () => {
  await deleteChangedGarden();
  assert.ok(button('Reload garden'));
  assert.equal(button('Delete garden'), undefined);
  assert.ok(button('Keep garden'));
});

test('after Reload, deleting sends the garden as read again', async () => {
  await deleteChangedGarden();
  f().gardenDelete = undefined;
  await click('Reload garden');
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  assert.deepEqual(
    f().gardenDeletions.map((item) => item.version),
    [1, 2],
  );
});

test('a Reload that fails says so and still offers no delete', async () => {
  await deleteChangedGarden();
  f().deniedGardenId = f().gardens[0].id;
  await click('Reload garden');
  assert.notEqual(document.querySelector('dialog[open] [role="alert"]').textContent, '');
  assert.equal(button('Delete garden'), undefined);
  assert.ok(button('Reload garden'));
});
