import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, button, click, editDraft, f, move, open } from '../../support/ui/workspace.mjs';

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
  assert.match(document.body.textContent, /Impossibile caricare o memorizzare la versione/);
  assert.doesNotMatch(document.body.textContent, /could not be loaded or saved/);
  assert.ok(button('Torna all’orto'), 'the bed editor stays open');
});
