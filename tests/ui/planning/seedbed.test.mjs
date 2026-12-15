import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, change, click, currentForm, editDraft, f, open, submit } from '../../support/ui/workspace.mjs';

test('manual-only seedbed sowings use Italian Plan draft controls and duplicate independently', async () => {
  const family = { id: 'family', name: 'Famiglia', version: 1, notes: '', plantSpacingCm: 30, rowSpacingCm: 40 };
  const tomato = { ...family, id: 'tomato', familyId: family.id, name: 'Pomodoro' };
  await open({
    locale: 'it',
    catalogue: { families: [family], plants: [tomato], cultivars: [], rules: [], isAdmin: false },
  });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  await click('Pianificazione del semenzaio');
  await click('Aggiungi semina manuale');
  await change(document.getElementById('seedbed-crop'), tomato.id);
  await change(document.getElementById('seedbed-manual-quantity'), '7');
  await submit();
  const seedbed = () => document.querySelector('section[aria-label="Semenzaio"]');
  assert.match(seedbed().textContent, /7 senza destinazione/);
  await click('Torna alla bozza');
  await click('Azioni della bozza');
  await click('Duplica bozza');
  await change(currentForm().querySelector('input[maxlength="120"]'), 'Altra bozza');
  await submit();
  await click('Pianifica bozza');
  await click('Pianificazione del semenzaio');
  await click('Modifica semina manuale');
  await change(document.getElementById('seedbed-manual-quantity'), '9');
  await submit();
  assert.equal(f().drafts.find((item) => item.id === 'draft-a').document.seedbed.manual[0].seeds, 7);
  assert.equal(f().drafts.find((item) => item.title === 'Altra bozza').document.seedbed.manual[0].seeds, 9);
});

test("the leave prompt's Save waits for a manual sowing and stays when it is not saved", async () => {
  const family = { id: 'family', name: 'Family', version: 1, notes: '', plantSpacingCm: 30, rowSpacingCm: 40 };
  const tomato = { ...family, id: 'tomato', familyId: family.id, name: 'Tomato' };
  await open({ catalogue: { families: [family], plants: [tomato], cultivars: [], rules: [], isAdmin: false } });
  await editDraft();
  await click('Plan draft');
  await click('Seedbed planning');
  await click('Add manual sowing');
  await change(document.getElementById('seedbed-crop'), tomato.id);
  await change(document.getElementById('seedbed-manual-quantity'), '7');
  f().failing('saveDraft');
  // The sheet is modal, so no screen opens the leave prompt over it today; the menu behind it is
  // pressed directly to reach the prompt's Save.
  const press = (label) =>
    act(async () => [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === label).click());
  await act(async () => document.querySelector('button[aria-label="App menu"]').click());
  await press('Catalogue');
  await press('Save and leave');
  assert.match(document.body.textContent, /Unable to leave/);
  await press('Stay');
  assert.equal(document.getElementById('seedbed-manual-quantity').value, '7');
  assert.notEqual(document.querySelector('h1')?.textContent, 'Catalogue');
});
