/*
 * The browser's address says which garden is open and which screen shows. A garden's address
 * opens that garden; the plain address opens the garden the tab had open last, else the first,
 * and becomes its address; an address the person cannot use says so and offers their gardens.
 * The catalogue and a garden's calendar have addresses of their own, and Back, on the screen
 * or the browser's, returns through the screens the person came by. Inside a garden the
 * address names the page, the open draft and the seedbed view: it opens them, and follows
 * them in the same history entry. The browser's Back asks before it leaves a form with
 * changes. Choosing a garden adds an entry, and Back or Forward to another garden's entry opens
 * that garden once the open one's steps are done.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { undoToast } from '../../support/ui/dom.mjs';
import {
  act,
  button,
  canvasProps,
  change,
  click,
  clickBack,
  draft,
  editDraft,
  emulatePhone,
  f,
  garden,
  open,
  openDialogs,
  openShell,
  root,
  selectedGardenView,
  selectedPage,
  startAt,
  switchPage,
  switchView,
  settled,
  travel,
  visible,
} from '../../support/ui/workspace.mjs';

const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };
const path = () => window.location.pathname;
const title = () => visible('[data-page-header] h1')[0].textContent;
const alert = () => visible('[role="alert"]').map((line) => line.textContent);

// The workspace screen that shows: the gardens, the calendar of the open garden, or the catalogue.
const screen = () => visible('[data-workspace-screen]').at(-1).dataset.workspaceScreen;

// Goes to a screen from the app menu.
async function goTo(name) {
  await click('Menu');
  await click(name);
}

// Chooses a garden in the open list, by the start of its row.
async function pick(name) {
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith(name));
  assert.ok(row, `No garden "${name}" in the list`);
  await act(async () => row.click());
}

test("a garden's address opens that garden, whichever is first in the list", async () => {
  startAt('/g/garden-b');
  await open({ gardens: [garden, orchard] });
  assert.match(title(), /Orchard/);
  assert.equal(path(), '/g/garden-b');
});

test('the plain address opens the first garden and becomes its address, with no new entry', async () => {
  const entries = window.history.length;
  await open({ gardens: [garden, orchard] });
  assert.match(title(), /Garden/);
  assert.equal(path(), '/g/garden-a');
  assert.equal(window.history.length, entries);
});

test('what follows the garden in an address is kept when the garden opens', async () => {
  startAt('/g/garden-b/drafts');
  await open({ gardens: [garden, orchard] });
  assert.match(title(), /Orchard/);
  assert.equal(path(), '/g/garden-b/drafts');
});

test('the address of a garden the person cannot open says so and offers their gardens', async () => {
  startAt('/g/someone-elses');
  await openShell({ gardens: [garden, orchard] });
  assert.equal(
    document.querySelector('section:is([aria-label="Actual state"], [aria-label="Drafts"])'),
    null,
    'no other garden opens in its place',
  );
  assert.deepEqual(alert(), ['This garden is no longer available, or your access was removed.']);
  assert.equal(path(), '/g/someone-elses', 'a reload says the same');
  await click('Choose a garden');
  await pick('Orchard');
  assert.match(title(), /Orchard/);
  assert.equal(path(), '/g/garden-b');
  assert.deepEqual(alert(), []);
});

test('an address the app does not have says the page does not exist and offers the gardens', async () => {
  startAt('/gardens/everything');
  await openShell({ gardens: [garden] });
  assert.equal(document.querySelector('section:is([aria-label="Actual state"], [aria-label="Drafts"])'), null);
  assert.deepEqual(alert(), ['This page does not exist.']);
  assert.ok(button('Choose a garden'));
});

// Makes a Back or Forward to an entry of another garden and waits, a turn at a time, until
// `arrived` holds: the move is held while the open garden takes its steps (the draft save at
// least), then made, and the other garden opens as on a reload.
async function crossTo(move, arrived) {
  await travel(move);
  for (let turn = 0; turn < 30 && !arrived(); turn++) await act(() => new Promise((resolve) => setTimeout(resolve, 1)));
  assert.ok(arrived(), 'The move did not arrive');
}

const opened = (name) => () => !!button(`Choose garden. Current garden: ${name}.`);

test('choosing another garden adds an entry: Back opens the first garden again, and Forward the second', async () => {
  await open({ gardens: [garden, orchard] });
  const entries = window.history.length;
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  assert.match(title(), /Orchard/);
  assert.equal(path(), '/g/garden-b');
  assert.equal(window.history.length, entries + 1);
  await crossTo(() => window.history.back(), opened('Garden'));
  assert.equal(path(), '/g/garden-a');
  await crossTo(() => window.history.forward(), opened('Orchard'));
  assert.equal(path(), '/g/garden-b');
  assert.deepEqual(alert(), []);
});

test('deleting the open garden returns the address to the start', async () => {
  await open({ gardens: [garden, orchard] });
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(path(), '/');
  assert.equal(window.sessionStorage.getItem('myco:workspace:owner-a:garden'), null, 'and the tab forgets it');
});

test('the catalogue, then the calendar, then Back twice returns through both, each with its address', async () => {
  await open();
  await goTo('Catalogue');
  assert.equal(screen(), 'catalogue');
  assert.equal(path(), '/catalogue');
  await goTo('Calendar');
  assert.equal(screen(), 'calendar');
  assert.equal(path(), '/g/garden-a/calendar');

  await travel(() => button('Back to catalogue').click());
  assert.equal(screen(), 'catalogue');
  assert.equal(path(), '/catalogue');
  await travel(() => button('Back to garden').click());
  assert.equal(screen(), 'gardens');
  assert.equal(path(), '/g/garden-a');
});

test("the browser's Back and Forward go through the same screens", async () => {
  await open();
  await goTo('Catalogue');
  await goTo('Calendar');
  assert.equal(path(), '/g/garden-a/calendar');
  await travel(() => window.history.back());
  assert.equal(screen(), 'catalogue');
  assert.ok(button('Back to garden'), 'Back on the screen names the garden it now leads to');
  await travel(() => window.history.back());
  assert.equal(screen(), 'gardens');
  assert.equal(path(), '/g/garden-a');
  await travel(() => window.history.forward());
  assert.equal(screen(), 'catalogue');
  await travel(() => window.history.forward());
  assert.equal(screen(), 'calendar');
  assert.ok(button('Back to catalogue'));
});

test("the catalogue's address opens the catalogue, and Back there puts the garden in its place", async () => {
  startAt('/catalogue');
  await open({ gardens: [garden, orchard] });
  assert.equal(screen(), 'catalogue');
  assert.equal(path(), '/catalogue');
  const entries = window.history.length;
  await click('Back to garden');
  assert.equal(screen(), 'gardens');
  assert.equal(path(), '/g/garden-a');
  assert.equal(window.history.length, entries, 'no entry of the app is behind a link: none is added');
});

test("a garden's calendar address opens that garden's calendar", async () => {
  startAt('/g/garden-b/calendar');
  await open({ gardens: [garden, orchard] });
  assert.equal(screen(), 'calendar');
  assert.equal(path(), '/g/garden-b/calendar');
  await click('Back to garden');
  assert.equal(screen(), 'gardens');
  assert.match(title(), /Orchard/);
  assert.equal(path(), '/g/garden-b');
});

test('the calendar address of a garden the person cannot open shows the message, not a calendar', async () => {
  startAt('/g/someone-elses/calendar');
  await openShell({ gardens: [garden] });
  assert.equal(document.querySelector('section:is([aria-label="Actual state"], [aria-label="Drafts"])'), null);
  assert.deepEqual(alert(), ['This garden is no longer available, or your access was removed.']);
  assert.equal(path(), '/g/someone-elses/calendar');
});

test('the screen comes from the address, and the tab keeps no note of it', async () => {
  const note = 'myco:workspace:owner-a:destination';
  window.sessionStorage.setItem(note, 'catalogue');
  await open();
  assert.equal(screen(), 'gardens', 'a note left by an earlier version is not followed');
  window.sessionStorage.removeItem(note);
  await goTo('Catalogue');
  assert.equal(window.sessionStorage.getItem(note), null);
});

test('on a phone, Back from the catalogue returns to the garden list it was opened from', async () => {
  const restore = emulatePhone();
  try {
    await open({ gardens: [garden, orchard] });
    await click('Back to gardens');
    await click('Create another garden');
    assert.equal(document.querySelector('dialog[open] h2')?.textContent, 'Create garden');
    await click('Menu');
    await click('Catalogue');
    assert.equal(screen(), 'catalogue');
    assert.equal(path(), '/catalogue');
    assert.equal(document.querySelector('dialog[open]'), null);
    await travel(() => button('Back to gardens').click());
    assert.equal(screen(), 'gardens');
    assert.equal(document.querySelector('dialog[open] h2')?.textContent, 'Create garden');
  } finally {
    restore();
  }
});

test("a draft's address opens that draft, ready to edit", async () => {
  startAt('/g/garden-a/drafts/draft-b');
  await open({ drafts: [draft(), draft('draft-b', 'Autumn')] });
  assert.equal(selectedPage(), 'drafts');
  assert.match(title(), /Autumn/);
  assert.ok(!canvasProps('garden').mode.readOnly);
  assert.equal(path(), '/g/garden-a/drafts/draft-b');
});

test('the address of the drafts opens the list of drafts, and /seedbed the seedbed of Actual state', async () => {
  startAt('/g/garden-a/drafts');
  await open();
  assert.equal(selectedPage(), 'drafts');
  assert.ok(visible('#garden-draft-choice')[0], 'the list of drafts shows');
  assert.equal(path(), '/g/garden-a/drafts');

  await act(async () => root.unmount());
  startAt('/g/garden-a/seedbed');
  await open();
  assert.equal(selectedPage(), 'actualState');
  assert.equal(selectedGardenView(), 'Seedbed');
  assert.equal(path(), '/g/garden-a/seedbed');
});

test('the address follows the page, the draft and the seedbed view, in the same entry', async () => {
  await open();
  const entries = window.history.length;
  await switchView('seedbed');
  assert.equal(path(), '/g/garden-a/seedbed');
  await switchView('layout');
  assert.equal(path(), '/g/garden-a');
  await switchPage('drafts');
  assert.equal(path(), '/g/garden-a/drafts');
  await editDraft();
  assert.equal(path(), '/g/garden-a/drafts/draft-a');
  await click('Choose draft');
  assert.equal(path(), '/g/garden-a/drafts', 'the list of drafts is open again');
  await switchPage('actualState');
  assert.equal(path(), '/g/garden-a');
  assert.equal(window.history.length, entries);
});

test('the address of a draft that is gone opens the list of drafts and says so', async () => {
  startAt('/g/garden-a/drafts/long-gone');
  await open();
  assert.equal(selectedPage(), 'drafts');
  assert.ok(visible('#garden-draft-choice')[0]);
  assert.match(alert().join(), /This draft is no longer available\./);
  assert.equal(path(), '/g/garden-a/drafts', 'a reload shows the list without the line');
});

test('the address of a closed draft opens the list of drafts and says where to reopen it', async () => {
  startAt('/g/garden-a/drafts/draft-b');
  await open({ drafts: [draft(), { ...draft('draft-b', 'Autumn'), closedAt: '2026-11-25T10:00:00Z' }] });
  assert.equal(selectedPage(), 'drafts');
  assert.match(alert().join(), /This draft is closed\. Reopen it from Closed drafts\./);
  assert.equal(path(), '/g/garden-a/drafts');
});

test('the menu returns from the catalogue to the address of the open draft', async () => {
  startAt('/g/garden-a/drafts/draft-a');
  await open();
  await goTo('Catalogue');
  assert.equal(path(), '/catalogue');
  await goTo('Gardens');
  assert.equal(screen(), 'gardens');
  assert.equal(selectedPage(), 'drafts');
  assert.equal(path(), '/g/garden-a/drafts/draft-a');
});

const gardenName = () => document.getElementById('garden-identity-name');

// The garden reached from the catalogue, a new name typed for it, and the browser's Back pressed.
async function backOverTypedName() {
  await open();
  await goTo('Catalogue');
  await goTo('Gardens');
  assert.equal(path(), '/g/garden-a');
  await click('Garden settings');
  await click('Rename garden');
  await change(gardenName(), 'Orchard');
  await travel(() => window.history.back());
  await settled();
}

test("the browser's Back asks before it leaves a form with changes", async () => {
  await backOverTypedName();
  assert.deepEqual(openDialogs(), ['Unsaved changes']);
  assert.equal(path(), '/g/garden-a');
  assert.equal(screen(), 'gardens');
});

test("Stay, asked by the browser's Back, keeps the address and the text", async () => {
  await backOverTypedName();
  await click('Stay');
  assert.deepEqual(openDialogs(), []);
  assert.equal(gardenName().value, 'Orchard');
  assert.equal(path(), '/g/garden-a');
});

test("Discard and leave, asked by the browser's Back, goes where Back led", async () => {
  await backOverTypedName();
  await travel(() => button('Discard and leave').click());
  assert.equal(path(), '/catalogue');
  assert.equal(screen(), 'catalogue');
});

test("the browser's Back with the menu open closes the menu with the screen it leaves", async () => {
  await open();
  await goTo('Catalogue');
  await click('Menu');
  assert.equal(openDialogs().length, 1);
  await travel(() => window.history.back());
  assert.equal(screen(), 'gardens');
  assert.deepEqual(openDialogs(), []);
});

test("Discard and leave on the browser's Back closes the sheet of the form it left", async () => {
  await open();
  await goTo('Catalogue');
  await goTo('Gardens');
  await click('Choose garden. Current garden: Garden.');
  await click('Create another garden');
  await change(document.querySelector('dialog[open] input[id$="new-garden-name"]'), 'Orchard');
  await travel(() => window.history.back());
  await settled();
  await travel(() => button('Discard and leave').click());
  assert.equal(screen(), 'catalogue');
  assert.deepEqual(openDialogs(), []);
});

test('the Undo message of a removed bed goes when the editor is left for another screen or page', async () => {
  const removeBed = async () => {
    await act(async () => canvasProps('garden').selection.onSelect('bed-a', {}));
    await act(async () =>
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
    );
    assert.ok(undoToast(), 'the message shows');
  };
  await open();
  await editDraft();
  await removeBed();
  await goTo('Catalogue');
  assert.equal(undoToast(), null);
  await goTo('Gardens');
  await click('Undo');
  await removeBed();
  await switchPage('actualState');
  assert.equal(undoToast(), null);
});

test("on a phone, Back to recap from the seedbed puts the garden's address back", async (t) => {
  t.after(emulatePhone());
  await open();
  await click('Seedbed');
  assert.equal(path(), '/g/garden-a/seedbed');
  await click('Back to recap');
  assert.equal(path(), '/g/garden-a');
});

test('planning from a calendar opened from the catalogue goes on in the list of drafts', async () => {
  await open();
  await goTo('Catalogue');
  await goTo('Calendar');
  assert.equal(path(), '/g/garden-a/calendar');
  await click('Plan activity');
  // A Back of the browser would arrive a task later.
  await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
  assert.equal(screen(), 'gardens');
  assert.equal(selectedPage(), 'drafts');
  assert.equal(path(), '/g/garden-a/drafts');
  await travel(() => window.history.back());
  assert.equal(screen(), 'catalogue');
});

test("Back and Forward to another garden's entries open that garden, on its calendar for a calendar's entry", async () => {
  await open({ gardens: [garden, orchard] });
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  await goTo('Calendar');
  assert.equal(path(), '/g/garden-b/calendar');
  await crossTo(() => window.history.go(-2), opened('Garden'));
  assert.equal(screen(), 'gardens');
  assert.equal(path(), '/g/garden-a');
  await crossTo(
    () => window.history.go(2),
    () => screen() === 'calendar' && path() === '/g/garden-b/calendar',
  );
  assert.equal(path(), '/g/garden-b/calendar');
  await clickBack('Back to garden');
  assert.equal(path(), '/g/garden-b');
  assert.ok(button('Choose garden. Current garden: Orchard.'));
  assert.deepEqual(alert(), []);
});

test('Back to the entry of a garden that is gone says so and offers the gardens left', async () => {
  await open({ gardens: [garden, orchard] });
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  f().gardens = [orchard];
  f().deniedGardenId = garden.id;
  await crossTo(
    () => window.history.back(),
    () => !!button('Choose a garden'),
  );
  assert.equal(path(), '/g/garden-a');
  assert.deepEqual(alert(), ['This garden is no longer available, or your access was removed.']);
  assert.ok(button('Choose a garden'));
});

// What the tab remembers of the workspace, by key.
function remembered() {
  const storage = window.sessionStorage;
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  return Object.fromEntries(
    keys.filter((key) => key.startsWith('myco:workspace')).map((key) => [key, storage.getItem(key)]),
  );
}

test('the tab remembers one thing, the garden it has open', async () => {
  await open();
  await switchPage('drafts');
  await editDraft();
  assert.deepEqual(remembered(), { 'myco:workspace:owner-a:garden': 'garden-a' });
});

test("under the catalogue's address the garden starts on its first page, whatever the tab once noted", async () => {
  window.sessionStorage.setItem(
    'myco:workspace:owner-a:view:garden-a',
    JSON.stringify({ page: 'drafts', view: 'layout', draftId: 'draft-a', phoneMap: false }),
  );
  startAt('/catalogue');
  await open();
  await click('Back to garden');
  assert.equal(screen(), 'gardens');
  assert.equal(selectedPage(), 'actualState');
  assert.equal(path(), '/g/garden-a');
});

test('a reload on the catalogue keeps the draft the person came from under it', async () => {
  startAt('/g/garden-a/drafts/draft-a');
  await open();
  await goTo('Catalogue');
  await act(async () => root.unmount());
  window.sessionStorage.removeItem('myco:workspace:owner-a:view:garden-a');
  await open();
  assert.equal(screen(), 'catalogue');
  await clickBack('Back to garden');
  assert.equal(selectedPage(), 'drafts');
  assert.ok(!canvasProps('garden').mode.readOnly);
  assert.equal(path(), '/g/garden-a/drafts/draft-a');
});
