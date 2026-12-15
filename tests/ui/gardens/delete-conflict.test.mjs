/*
 * Deleting a garden that changed in another session: the refusal offers Reload, and the
 * garden read again can then be deleted.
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
  assert.match(
    document.querySelector('[role="alert"]').textContent,
    /This garden changed in another session\. Reload it before deleting\./,
  );
});

test('a delete refused because the garden changed offers Reload and no second delete', async () => {
  await deleteChangedGarden();
  assert.ok(button('Reload garden'));
  assert.equal(button('Delete garden').disabled, true);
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

test(
  'a Reload that fails keeps Delete disabled',
  { todo: 'red: a failed Reload enables Delete again with the old version (Stage 2)' },
  async () => {
    await deleteChangedGarden();
    f().deniedGardenId = f().gardens[0].id;
    await click('Reload garden');
    assert.ok(document.querySelector('[role="alert"]'));
    assert.equal(button('Delete garden').disabled, true);
    assert.ok(button('Reload garden'));
  },
);
