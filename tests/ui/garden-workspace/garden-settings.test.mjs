/*
 * Sharing, deleting and renaming a garden from the workspace's Garden settings, the only place
 * the app offers them. Sharing goes through the real sharing repository behind a fake Supabase
 * client.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { refusal } from '../../support/stand-ins/fixture.ts';
import { fakeSupabase } from '../../support/supabase-client.mjs';
import {
  act,
  button,
  change,
  click,
  day,
  editDraft,
  emulatePhone,
  f,
  garden,
  move,
  open,
  record,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

const rpc = (request) => request.url.pathname.replace('/rest/v1/rpc/', '');
const text = () => document.getElementById('root').textContent;

// Answers the member list with nobody, and every other call with nothing.
const privateGarden = () => fakeSupabase((request) => ({ data: rpc(request) === 'list_garden_members' ? [] : null }));

test('the owner adds an editor from Garden settings', async () => {
  const { requests } = privateGarden();
  await open();
  await click('Garden settings');
  assert.ok(button('Rename garden') && button('Garden location'), 'the owner renames and relocates the garden');
  assert.equal(button('Leave garden'), undefined, 'the owner deletes the garden instead of leaving it');
  await click('Share garden');
  await act(tick);
  assert.match(text(), /This garden is currently private/);
  const email = document.querySelector('input[type="email"]');
  await change(email, 'editor@example.test');
  await click('Add editor');
  await act(tick);
  assert.deepEqual(
    requests.filter((request) => rpc(request) === 'share_garden').map((request) => request.body),
    [{ p_garden_id: 'garden-a', p_email: 'editor@example.test' }],
  );
});

test('an editor of a shared garden reads who may share it, and cannot delete it', async () => {
  privateGarden();
  await open({ garden: { ...garden, ownerId: 'someone-else' } });
  await click('Garden settings');
  assert.equal(button('Delete garden'), undefined);
  await click('Share garden');
  assert.match(text(), /Only the owner can add or remove people/);
  assert.equal(button('Add editor'), undefined);
});

test('an editor of a shared garden is offered neither Rename garden nor Garden location', async () => {
  privateGarden();
  await open({ garden: { ...garden, ownerId: 'someone-else' } });
  await click('Garden settings');
  assert.equal(button('Rename garden'), undefined);
  assert.equal(button('Garden location'), undefined);
});

test('an editor leaves a shared garden from Garden settings once confirmed, and sees the garden list', async () => {
  const { requests } = privateGarden();
  const leaves = () => requests.filter((request) => rpc(request) === 'leave_garden').map((request) => request.body);
  await open({ garden: { ...garden, ownerId: 'someone-else' } });
  await click('Garden settings');
  await click('Leave garden');
  assert.match(text(), /Leave “Garden”/);
  await click('Keep garden');
  assert.deepEqual(leaves(), []);
  await click('Leave garden');
  await click('Leave garden');
  await act(tick);
  assert.deepEqual(leaves(), [{ p_garden_id: 'garden-a' }]);
  assert.equal(document.querySelector('section:is([aria-label="Actual state"], [aria-label="Drafts"])'), null);
  assert.match(text(), /Your gardens/);
});

test('leaving a shared garden waits for the open draft to be saved', async () => {
  const { requests } = privateGarden();
  const leaves = () => requests.filter((request) => rpc(request) === 'leave_garden');
  let release;
  await open({ garden: { ...garden, ownerId: 'someone-else' } });
  await editDraft();
  f().draftSave = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await move(150);
  await click('Garden settings');
  await click('Leave garden');
  await click('Leave garden');
  await act(tick);
  assert.deepEqual(leaves(), [], 'the draft save is still in flight');
  await act(async () => release());
  await act(tick);
  assert.equal(f().draftWrites.at(-1).document.beds[0].xCm, 150);
  assert.equal(leaves().length, 1);
});

test('Delete garden names the garden, can be kept, and deletes it once confirmed', async () => {
  await open({ gardenDeletions: [] });
  await click('Garden settings');
  await click('Delete garden');
  assert.match(text(), /Delete “Garden”/);
  await click('Keep garden');
  assert.deepEqual(f().gardenDeletions, []);
  assert.ok(button('Share garden'), 'Keep garden returns to the settings menu');
  await click('Delete garden');
  await click('Delete garden');
  assert.deepEqual(
    f().gardenDeletions.map((item) => [item.id, item.version]),
    [['garden-a', 1]],
  );
});

test('a delete in flight cannot be sent twice or kept, and a failed one says so and can be tried again', async () => {
  let finish;
  await open({
    gardenDeletions: [],
    gardenDelete: () =>
      new Promise((resolve, reject) => {
        finish = { resolve, reject };
      }),
  });
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  assert.equal(f().gardenDeletions.length, 1);
  assert.equal(button('Keep garden').disabled, true);
  await act(async () => button('Deleting…').click());
  assert.equal(f().gardenDeletions.length, 1);
  await act(async () => finish.reject(Error('Network failed')));
  assert.match(document.querySelector('[role="alert"]').textContent, /Check your connection/);
  assert.equal(button('Keep garden').disabled, false);
  await click('Delete garden');
  assert.equal(f().gardenDeletions.length, 2);
  await act(async () => finish.resolve());
});

test("a delete stopped by the open draft's failed save says why and offers no reload that saves the draft again", async () => {
  await open({ gardenDeletions: [] });
  await editDraft();
  f().draftSave = () => {
    throw refusal('40001');
  };
  await move(150);
  await act(tick);
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.match(
    visible('[role="alert"]')
      .map((item) => item.textContent)
      .join(' '),
    /changed/,
  );
  assert.equal(button('Reload garden'), undefined, 'the reload would save the draft and fail the same way');
  assert.ok(button('Delete garden'));
  assert.deepEqual(f().gardenDeletions, []);
});

test('while a delete runs, Actual state waits, and goes on once it fails', async () => {
  let finish;
  await open({
    gardenDeletions: [],
    gardenDelete: () =>
      new Promise((resolve, reject) => {
        finish = reject;
      }),
  });
  const waiting = () => visible('section[aria-label="Actual state"] [inert]').length > 0;
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  assert.ok(waiting(), 'Actual state waits for the delete');
  await act(async () => finish(Error('Network failed')));
  assert.equal(waiting(), false);
});

test('while a leave runs, Actual state waits, and goes on once it fails', async () => {
  const waiting = () => visible('section[aria-label="Actual state"] [inert]').length > 0;
  let refuse;
  fakeSupabase((request) =>
    rpc(request) === 'leave_garden'
      ? new Promise((resolve) => {
          refuse = () => resolve({ data: { message: 'Network failed' }, status: 500 });
        })
      : { data: rpc(request) === 'list_garden_members' ? [] : null },
  );
  await open({ garden: { ...garden, ownerId: 'someone-else' } });
  await click('Garden settings');
  await click('Leave garden');
  await click('Leave garden');
  await act(tick);
  assert.ok(waiting(), 'Actual state waits for the leave');
  await act(async () => refuse());
  await act(tick);
  assert.equal(waiting(), false);
});

// The rename form's field, in the side panel or in a phone's sheet.
const nameField = () => visible('input[id$="garden-identity-name"]')[0];

test('while a rename saves, Actual state and the garden editor of a draft wait, and go on once it is saved', async () => {
  let finish;
  await open({ gardenRename: () => new Promise((resolve) => (finish = resolve)) });
  const waiting = (selector) => visible(selector).length > 0;
  await click('Garden settings');
  await click('Rename garden');
  await change(nameField(), 'Orchard');
  await submit();
  assert.ok(waiting('section[aria-label="Actual state"] [inert]'), 'Actual state waits for the rename');
  await act(async () => finish());
  assert.equal(waiting('section[aria-label="Actual state"] [inert]'), false);
  await editDraft();
  await click('Garden settings');
  await click('Rename garden');
  await change(nameField(), 'Allotment');
  await submit();
  assert.ok(waiting('footer[inert]'), "the garden editor's tools wait for the rename");
  await act(async () => finish());
  assert.equal(waiting('footer[inert]'), false);
});

// A new name sent from Garden settings, which the network refuses.
async function failedRename() {
  await open({ gardenRename: () => Promise.reject(Error('Network failed')) });
  await click('Garden settings');
  await click('Rename garden');
  await change(nameField(), 'Orchard');
  await submit();
}

test('a failed rename says why', async () => {
  await failedRename();
  assert.match(document.querySelector('[role="alert"]')?.textContent ?? '', /Check your connection/);
});

test('the message of a failed rename is gone when Garden settings opens again', async () => {
  await failedRename();
  await click('Close');
  await click('Discard and leave');
  await click('Garden settings');
  assert.equal(document.querySelector('[role="alert"]'), null);
});

test('a rename that fails after Actual state closed Garden settings by itself leaves no message for the next opening', async () => {
  let load;
  let fail;
  await open({
    records: [record('existing', day())],
    timelineLoad: () => new Promise((resolve) => (load = resolve)),
    gardenRename: () => new Promise((_resolve, reject) => (fail = reject)),
  });
  await click('Garden settings');
  await click('Rename garden');
  await change(nameField(), 'Orchard');
  await submit();
  await act(async () => load());
  await act(tick);
  assert.equal(nameField(), undefined, 'Actual state closed its panels when the recorded garden came');
  await act(async () => fail(Error('Network failed')));
  await act(tick);
  await click('Garden settings');
  const messages = visible('[role="alert"]').filter((item) => /Check your connection/.test(item.textContent));
  assert.equal(messages.length, 0);
});

test("on a phone, the recap's Garden settings renames the garden", async (t) => {
  t.after(emulatePhone());
  await open();
  await click('Garden settings');
  await click('Rename garden');
  await change(nameField(), 'Orchard');
  await submit();
  assert.equal(visible('dialog[open]').length, 0, 'the sheet closes once the name is saved');
  assert.match(visible('h1')[0].textContent, /Orchard/);
});

test('after the last garden is deleted, the title of the gardens has the focus', async () => {
  await open({ gardenDeletions: [] });
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  await act(tick);
  assert.equal(document.querySelector('section:is([aria-label="Actual state"], [aria-label="Drafts"])'), null);
  assert.equal(document.activeElement, document.querySelector('h1'));
  assert.equal(document.activeElement.textContent, 'Your gardens');
});

test('Delete garden says everything that goes with it', async () => {
  await open();
  await click('Garden settings');
  await click('Delete garden');
  assert.match(
    text(),
    /for everyone who shares it: beds, drafts, planned and recorded work, notes and photos, composters, seedbed and calendar links/,
  );
});
