import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  canvasProps,
  change,
  click,
  editDraft,
  f,
  garden,
  move,
  open,
  switchPage,
  travel,
  visible,
} from '../../support/ui/workspace.mjs';

// Whether the browser would ask before the page is closed or reloaded now.
function warnsBeforeUnload() {
  const event = new window.Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

test('the browser warns before closing the page while a draft save waits, and not once it is saved', async () => {
  let release;
  await open();
  f().draftSave = () => new Promise((resolve) => (release = resolve));
  await editDraft();
  await move(75);
  assert.equal(warnsBeforeUnload(), true);
  await act(async () => release());
  assert.equal(f().drafts[0].document.beds[0].xCm, 75);
  assert.equal(warnsBeforeUnload(), false);
});

test('the browser warns before closing the page after a draft save failed', async () => {
  await open();
  f().failing('saveDraft');
  await editDraft();
  await move(75);
  assert.equal(warnsBeforeUnload(), true);
});

test('leaving a bed after a failed save shows why, in the language of the app', async () => {
  await open({ locale: 'it' });
  f().failing('saveDraft');
  await editDraft('draft-a', 'Vai alla bozza');
  await move(75);
  await click('Select fixture bed');
  await click('Modifica proda');
  await click('Torna all’orto');
  assert.match(
    document.body.textContent,
    /Connessione non riuscita\. Controlla la connessione e riprova\. Le modifiche sono ancora qui\./,
  );
  assert.doesNotMatch(document.body.textContent, /Could not connect/);
  assert.ok(button('Torna all’orto'), 'the bed editor stays open');
});

test("the browser's Back to another garden after a failed draft save keeps the draft and says why", async () => {
  const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };
  await open({ gardens: [garden, orchard] });
  await click('Choose garden. Current garden: Garden.');
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith('Orchard'));
  await act(async () => row.click());
  f().failing('saveDraft');
  const failing = f().draftSave;
  let attempts = 0;
  f().draftSave = () => {
    attempts += 1;
    return failing();
  };
  await editDraft();
  await move(75);
  // The editor's own save has failed and said so already: the Back must try again.
  const before = attempts;
  const editing = window.location.pathname;
  // The move is held while the draft is saved: the person returns to the entry they left, and stays.
  await travel(() => window.history.back());
  for (let turn = 0; turn < 40 && attempts === before; turn++)
    await act(() => new Promise((resolve) => setTimeout(resolve, 1)));
  assert.ok(attempts > before, 'the Back saves the draft first');
  for (let turn = 0; turn < 40; turn++) await act(() => new Promise((resolve) => setTimeout(resolve, 1)));
  assert.equal(window.location.pathname, editing, 'and stays once that save has failed');
  assert.match(document.body.textContent, /Could not connect/);
  assert.equal(f().drafts[0].document.beds[0].xCm, garden.beds[0].xCm, 'the draft was not saved');
  assert.equal(canvasProps('garden').beds[0].xCm, 75, 'the editor keeps the change');
  assert.ok(visible('section:is([aria-label="Actual state"], [aria-label="Drafts"])')[0], "the garden's page stays");
});

test('leaving with two changed forms asks about each, and Stay on the second keeps its changes', async () => {
  await open();
  await editDraft();
  await click('Add bed');
  await change(document.getElementById('bed-name'), 'Unsaved bed');
  await switchPage('actualState');
  await click('Garden settings');
  await click('Rename garden');
  await change(visible('#garden-identity-name')[0], 'Orchard');
  await click('Menu');
  const catalogue = [...document.querySelectorAll('dialog[open] button')].find(
    (item) => item.textContent.trim() === 'Catalogue',
  );
  await act(async () => catalogue.click());
  await click('Discard and leave');
  assert.ok(button('Save and leave'), 'the bed form is asked about too');
  await click('Stay');
  // The bed form is on the hidden Drafts screen, so its field id carries that screen's scope.
  assert.ok([...document.querySelectorAll('input')].some((input) => input.value === 'Unsaved bed'));
  assert.equal(
    [...document.querySelectorAll('h1')].some((heading) => heading.textContent === 'Catalogue'),
    false,
  );
});
