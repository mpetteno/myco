import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  DeleteGardenDialog,
  GardenSharingPanel,
  I18nProvider,
  act,
  button,
  choose,
  click,
  createElement,
  createRoot,
  currentTranslations,
  openBed,
  renderEditorLocale,
  root,
  selectArea,
  setRoot,
  type,
} from '../../support/ui/layout-editor.mjs';

test('Italian editor controls preserve unsaved bed fields, names and saved crop references across locale changes', async () => {
  await openBed();
  await click('Settings');
  await type('bed-name', 'My own bed <&>');
  await type('bed-width', '145');
  await renderEditorLocale('it-IT');
  assert.equal(document.documentElement.lang, 'it');
  assert.equal(document.getElementById('bed-name').value, 'My own bed <&>');
  assert.equal(document.getElementById('bed-width').value, '145');
  assert.match(document.querySelector('label[for="bed-width"]').textContent, /Larghezza/);
  assert.ok(button('Salva proda'));
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await type('bed-name', '');
  await click('Salva proda');
  assert.match(document.getElementById('bed-error').textContent, /Inserisci/);
  await type('bed-name', 'My own bed <&>');
  await click('Salva proda');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].name, 'My own bed <&>');
  await click('Torna all’orto');
  assert.ok(button('Aggiungi proda') || button('Modifica proda'));
  assert.ok(document.querySelector('nav[aria-label="Vista dell’orto"]'));
});

test('Italian mixed controls retain canonical Repeat, Shifted and Mirrored values through saves and Undo/Redo', async () => {
  const original = patternPlan(patternArea('in-row'));
  await openBed({ ...bed, areaPlan: original }, { locale: 'it-IT' });
  await selectArea();
  const label = (id) => document.querySelector(`label[for="${id}"]`).textContent;
  assert.match(label('planting-area-direction'), /Direzione delle file/);
  assert.match(label('planting-row-count'), /Numero di file/);
  assert.match(label('planting-row-spacing'), /Distanza desiderata tra le file/);
  assert.match(label('row-pattern'), /Schema/);
  assert.deepEqual(
    [...document.getElementById('in-row-sequence').options].map((option) => option.value),
    ['repeat', 'shifted', 'mirrored'],
  );
  assert.deepEqual(
    [...document.getElementById('in-row-sequence').options].map((option) => option.textContent.split(' — ')[0]),
    ['Ripetuto', 'Sfalsato', 'Speculare'],
  );
  assert.match(document.getElementById('selected-area-name').textContent, /Piante alternate/);
  assert.match(document.getElementById('selected-area-name').textContent, /Crop a/);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  for (const sequence of ['shifted', 'mirrored']) {
    await choose('in-row-sequence', sequence);
    const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
    assert.equal(saved.areas[0].pattern.sequence, sequence);
    assert.deepEqual(saved.areas[0].pattern.entries, original.areas[0].pattern.entries);
  }
  await click('Annulla');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.sequence, 'shifted');
  await click('Ripeti');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.sequence, 'mirrored');
  const savedCount = globalThis.__editorFixture.saves.length;
  const spacingId = `pattern-spacing-${original.areas[0].pattern.entries[0].id}`;
  await type(spacingId, '');
  assert.match(document.body.textContent, /Voce dello schema non valida/);
  await renderEditorLocale('en');
  assert.equal(document.getElementById(spacingId).value, '');
  assert.equal(globalThis.__editorFixture.saves.length, savedCount);
  assert.match(document.body.textContent, /Invalid row component/);
  await renderEditorLocale('it');
  assert.equal(document.getElementById(spacingId).value, '');
  assert.match(document.body.textContent, /Voce dello schema non valida/);
  assert.equal(globalThis.__editorFixture.saves.length, savedCount);
});

test('Italian planting controls include single crops, broadcast quantities, clearances and destructive confirmations', async () => {
  await openBed({ ...bed, areaPlan: patternPlan(patternArea('single')) }, { locale: 'it' });
  await selectArea();
  assert.equal(document.getElementById('row-pattern').selectedOptions[0].textContent, 'Coltura singola');
  assert.match(document.querySelector('label[for="plant-clearance-left"]').textContent, /Sinistra/);
  await choose('area-kind', 'broadcast');
  assert.equal(document.getElementById('area-kind').value, 'broadcast');
  assert.match(document.querySelector('label[for="broadcast-density"]').textContent, /Densità di semina/);
  await type('broadcast-density', '3');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].density, 3);
  await act(async () => globalThis.__editorCanvas.onSelect(null));
  await click('Elimina tutte le aree');
  assert.match(document.querySelector('dialog').textContent, /Eliminare tutte le aree di questa proda/);
  await click('Mantieni le aree');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].kind, 'broadcast');
});

test('garden save failures display the active language without changing or retrying the queued document', async () => {
  await openBed(bed, { locale: 'it' });
  globalThis.__editorFixture.save = async () => {
    throw { code: '42501' };
  };
  await click('Aggiungi area');
  assert.match(document.body.textContent, /Non hai il permesso di accedere a questo orto/);
  assert.match(document.body.textContent, /Le modifiche attuali non sono salvate/);
  const saved = structuredClone(globalThis.__editorFixture.saves);
  await renderEditorLocale('en');
  assert.match(document.body.textContent, /You do not have permission to access this garden/);
  assert.deepEqual(globalThis.__editorFixture.saves, saved);
});

test('Italian garden action dialogs translate permissions and preserve user names literally', async () => {
  setRoot(createRoot(document.getElementById('root')));
  const name = 'My garden <$&>';
  await act(async () =>
    root.render(
      createElement(
        I18nProvider,
        { locale: 'it-IT' },
        createElement(DeleteGardenDialog, {
          name,
          onDelete: async () => {
            throw { code: '42501' };
          },
          onCancel: () => {},
        }),
        createElement(GardenSharingPanel, { gardenId: 'garden-a', isOwner: false }),
      ),
    ),
  );
  assert.equal(document.querySelector('dialog h2').textContent, `Eliminare «${name}»?`);
  assert.match(document.body.textContent, /Solo il proprietario può aggiungere o rimuovere persone/);
  await click('Elimina orto');
  assert.match(document.querySelector('dialog [role="alert"]').textContent, /Non hai il permesso/);
  assert.ok(button('Mantieni orto'));
});

test('catalogue language updates change mixed crop labels without autosaving or rewriting saved snapshots', async () => {
  const original = patternPlan(patternArea('in-row'));
  const translations = original.areas[0].pattern.entries.map((entry, index) => ({
    entity: 'plant_types',
    entry_id: entry.plant.id,
    locale: 'it',
    source_version: entry.plant.typeVersion,
    source_fields: { name: entry.plant.name },
    version: 1,
    fields: { name: `Coltura ${index + 1}` },
  }));
  await openBed(
    { ...bed, areaPlan: original },
    { locale: 'it', translationData: { entries: [], translations, isAdmin: true } },
  );
  await selectArea();
  assert.match(document.getElementById('selected-area-name').textContent, /Coltura 1/);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await act(async () =>
    currentTranslations.saved({ ...translations[0], version: 2, fields: { name: 'Coltura aggiornata' } }),
  );
  assert.match(document.getElementById('selected-area-name').textContent, /Coltura aggiornata/);
  assert.deepEqual(globalThis.__editorCanvas.plan, original);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await renderEditorLocale('en');
  assert.match(document.getElementById('selected-area-name').textContent, /Crop a/);
  await renderEditorLocale('it');
  await choose('in-row-sequence', 'shifted');
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.areas[0].pattern.sequence, 'shifted');
  assert.deepEqual(saved.areas[0].pattern.entries, original.areas[0].pattern.entries);
});
