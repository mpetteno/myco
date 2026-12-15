import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  canvasProps,
  act,
  change,
  chooser,
  click,
  currentForm,
  draft,
  editDraft,
  f,
  field,
  garden,
  open,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

test('Plan draft manages the seedbed buffer and updates linked area counts', async () => {
  const first = patternArea('single');
  const second = patternArea('single', { id: 'area-b', yCm: 200, lengthCm: 140 });
  const doc = { ...garden, beds: [{ ...garden.beds[0], lengthCm: 400, areaPlan: patternPlan(first, second) }] };
  const saved = draft('draft-a', 'Spring', doc);
  saved.document.seedbed = {
    links: [first, second].map((area) => ({
      bedId: doc.beds[0].id,
      areaId: area.id,
      cropKey: area.pattern.plant.id,
    })),
    manual: [],
  };
  await open({ drafts: [saved, draft('draft-b', 'Summer')] });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => canvasProps().selection.onSelect(first.id));
  await click('Back to garden');
  await click('Plan draft');
  await click('Seedbed planning');

  const tiles = () => visible('section[aria-label="Seedbed"] h2').map((heading) => heading.closest('li'));
  assert.equal(tiles().length, 1);
  assert.match(tiles()[0].textContent, /25 for garden areas/);
  await click('Add buffer');
  await change(field('Extra seeds'), '4');
  await submit();
  assert.match(tiles()[0].textContent, /29 seeds to sow/);
  assert.match(tiles()[0].textContent, /25 for garden areas/);
  assert.match(tiles()[0].textContent, /\+4 buffer/);
  assert.match(tiles()[0].querySelector('details').textContent, /Herbs · Area 2 · 10 seeds/);

  await click('Back to draft');
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => canvasProps().handlers.onBounds(second.id, { ...second, lengthCm: 200 }));
  await click('Back to garden');
  await click('Plan draft');
  await click('Seedbed planning');
  assert.match(tiles()[0].textContent, /30 for garden areas/);
  assert.match(tiles()[0].textContent, /\+4 buffer/);
  await click('Back to draft');
  await click('Undo');
  await click('Plan draft');
  assert.match(tiles()[0].textContent, /25 for garden areas/);
  await click('Back to draft');
  await chooser();
  await editDraft('draft-b');
  await click('Plan draft');
  assert.equal(tiles().length, 0);
});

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

test(
  "the leave prompt's Save waits for a manual sowing and stays when it is not saved",
  { todo: "red: the manual sowing form answers 'saved' before its save runs (Stage 2)" },
  async () => {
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
      act(async () =>
        [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === label).click(),
      );
    await act(async () => document.querySelector('button[aria-label="App menu"]').click());
    await press('Catalogue');
    await press('Save and leave');
    assert.match(document.body.textContent, /Unable to leave/);
    await press('Stay');
    assert.equal(document.getElementById('seedbed-manual-quantity').value, '7');
    assert.notEqual(document.querySelector('h1')?.textContent, 'Catalogue');
  },
);
