import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  change,
  click,
  currentForm,
  editDraft,
  f,
  open,
  submit,
  transplantReadinessFixture,
  withManualSowing,
} from '../../support/ui/workspace.mjs';

test('manual-only seedbed sowings use Italian Plan draft controls and duplicate independently', async () => {
  const family = { id: 'family', name: 'Famiglia', version: 1, notes: '', plantSpacingCm: 30, rowSpacingCm: 40 };
  const tomato = { ...family, id: 'tomato', familyId: family.id, name: 'Pomodoro' };
  await open({
    locale: 'it',
    catalogue: { families: [family], crops: [tomato], cultivars: [], rules: [] },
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
  await open({ catalogue: { families: [family], crops: [tomato], cultivars: [], rules: [] } });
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
  await act(async () => document.querySelector('button[aria-label="Menu"]').click());
  await press('Catalogue');
  await press('Save and leave');
  assert.match(document.body.textContent, /Unable to leave/);
  await press('Stay');
  assert.equal(document.getElementById('seedbed-manual-quantity').value, '7');
  assert.notEqual(document.querySelector('h1')?.textContent, 'Catalogue');
});

test('removing a sowing added by hand asks first', async () => {
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await click('Seedbed planning');
  await click('Edit manual sowing');
  const sheets = () => [...document.querySelectorAll('dialog[open]')];
  const inQuestion = (label) =>
    [...sheets().at(-1).querySelectorAll('button')].find((item) => item.textContent === label);
  await change(document.getElementById('seedbed-manual-quantity'), '9');
  await click('Remove manual sowing');
  assert.equal(sheets().at(-1).getAttribute('role'), 'alertdialog');
  assert.match(sheets().at(-1).textContent, /Remove this sowing\? You will have to enter its number of seeds again\./);
  await act(async () => inQuestion('Cancel').click());
  assert.equal(sheets().length, 1);
  assert.equal(document.getElementById('seedbed-manual-quantity').value, '9');
  assert.equal(f().draftWrites, undefined);
  await click('Remove manual sowing');
  await act(async () => inQuestion('Remove manual sowing').click());
  assert.equal(sheets().length, 0);
  assert.deepEqual(f().drafts[0].document.seedbed.manual, []);
  assert.equal(button('Edit manual sowing'), undefined);
});

test('a sowing that cannot be saved or removed says why in its own dialog', async () => {
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await click('Seedbed planning');
  await click('Edit manual sowing');
  const sheets = () => [...document.querySelectorAll('dialog[open]')];
  const alerts = () => [...sheets().at(-1).querySelectorAll('[role="alert"]')].map((item) => item.textContent).join('');
  await change(document.getElementById('seedbed-manual-quantity'), '9');
  assert.equal(alerts(), '');
  f().failing('saveDraft', Error('Save refused'));
  await submit();
  assert.match(alerts(), /Check your connection/);
  assert.equal(document.getElementById('seedbed-manual-quantity').value, '9');
  f().failing('saveDraft', Error('Save refused'));
  await click('Remove manual sowing');
  await act(async () =>
    [...sheets().at(-1).querySelectorAll('button')].find((item) => item.textContent === 'Remove manual sowing').click(),
  );
  assert.equal(sheets().length, 1, 'the question closes and the form stays');
  assert.match(alerts(), /Check your connection/);
});

test(
  'after a sowing is removed the focus goes to the next one, or to Add manual sowing',
  { todo: 'red: it falls to the page' },
  async () => {
    const start = withManualSowing(transplantReadinessFixture());
    const [first] = start.drafts[0].document.seedbed.manual;
    start.drafts[0].document.seedbed.manual.push({
      crop: { ...first.crop, id: 'zucchini', name: 'Zucchini' },
      seeds: 3,
    });
    await open(start);
    await editDraft();
    await click('Plan draft');
    await click('Seedbed planning');
    const remove = async () => {
      await click('Edit manual sowing');
      await click('Remove manual sowing');
      const question = [...document.querySelectorAll('dialog[open]')].at(-1);
      await act(async () =>
        [...question.querySelectorAll('button')].find((item) => item.textContent === 'Remove manual sowing').click(),
      );
    };
    await remove();
    assert.equal(f().drafts[0].document.seedbed.manual.length, 1);
    assert.equal(document.activeElement, button('Edit manual sowing'));
    await remove();
    assert.equal(document.activeElement, button('Add manual sowing'));
  },
);
