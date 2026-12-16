import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, button, change, click, editDraft, f, move, open, switchPage } from '../../support/ui/workspace.mjs';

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

test('leaving with two changed forms asks about each, and Stay on the second keeps its changes', async () => {
  await open();
  await editDraft();
  await click('Add bed');
  await change(document.getElementById('bed-name'), 'Unsaved bed');
  await switchPage('inspect');
  await click('Add composter');
  await change(document.getElementById('composter-side'), '105');
  await click('App menu');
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
