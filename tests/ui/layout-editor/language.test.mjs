import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  canvasProps,
  DeleteGardenDialog,
  dataError,
  GardenSharingPanel,
  I18nProvider,
  act,
  button,
  choose,
  click,
  createElement,
  createRoot,
  openBed,
  readCatalogueAgain,
  renderEditorLocale,
  root,
  selectArea,
  setRoot,
  type,
  WorkspaceNavigationProvider,
} from '../../support/ui/layout-editor.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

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
  assert.equal(globalThis.__fixture.saves.length, 0);
  await type('bed-name', '');
  await click('Salva proda');
  assert.match(document.getElementById('bed-name-error').textContent, /Inserisci/);
  await type('bed-name', 'My own bed <&>');
  await click('Salva proda');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].name, 'My own bed <&>');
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
  assert.equal(globalThis.__fixture.saves.length, 0);
  for (const sequence of ['shifted', 'mirrored']) {
    await choose('in-row-sequence', sequence);
    const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan;
    assert.equal(saved.areas[0].pattern.sequence, sequence);
    assert.deepEqual(saved.areas[0].pattern.components, original.areas[0].pattern.components);
  }
  await click('Annulla');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.sequence, 'shifted');
  await click('Ripeti');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.sequence, 'mirrored');
  const savedCount = globalThis.__fixture.saves.length;
  const spacingId = `pattern-spacing-${original.areas[0].pattern.components[0].id}`;
  await type(spacingId, '');
  assert.match(document.body.textContent, /Inserisci una distanza maggiore di 0 cm\./);
  await renderEditorLocale('en');
  assert.equal(document.getElementById(spacingId).value, '');
  assert.equal(globalThis.__fixture.saves.length, savedCount);
  assert.match(document.body.textContent, /Enter a distance above 0 cm\./);
  await renderEditorLocale('it');
  assert.equal(document.getElementById(spacingId).value, '');
  assert.match(document.body.textContent, /Inserisci una distanza maggiore di 0 cm\./);
  assert.equal(globalThis.__fixture.saves.length, savedCount);
});

test('the bed copy message shown before a language switch shows in the new language', async () => {
  await openBed({ ...bed, areaPlan: patternPlan(patternArea('single')) });
  await selectArea();
  await click('Copy area');
  assert.match(document.body.textContent, /Copied “[^”]+”\./);
  await renderEditorLocale('it');
  assert.match(document.body.textContent, /«[^»]+» copiata\./);
  assert.doesNotMatch(document.body.textContent, /Copied “/);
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
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].density, 3);
  await act(async () => canvasProps().selection.onSelect(null));
  await click('Elimina tutte le aree');
  assert.match(document.querySelector('dialog').textContent, /Eliminare tutte le aree di questa proda/);
  await click('Mantieni le aree');
  assert.equal(canvasProps().plan.areas[0].kind, 'broadcast');
});

test('garden save failures display the active language without changing or retrying the queued document', async () => {
  await openBed(bed, { locale: 'it' });
  globalThis.__fixture.failing('saveGarden', { code: '42501' });
  await click('Aggiungi area');
  assert.match(document.body.textContent, /Non è più disponibile oppure il tuo accesso all’orto è stato rimosso\./);
  assert.match(document.body.textContent, /Le modifiche attuali non sono salvate/);
  const saved = structuredClone(globalThis.__fixture.saves);
  await renderEditorLocale('en');
  assert.match(document.body.textContent, /This is no longer available, or your access to the garden was removed\./);
  assert.deepEqual(globalThis.__fixture.saves, saved);
});

test('Italian garden action dialogs translate permissions and preserve user names literally', async () => {
  setRoot(createRoot(document.getElementById('root')));
  const name = 'My garden <$&>';
  await act(async () =>
    root.render(
      createElement(
        I18nProvider,
        { locale: 'it-IT' },
        inWorkspace({ WorkspaceNavigationProvider }, [
          createElement(DeleteGardenDialog, {
            key: 'delete',
            name,
            // What the gardens repository throws when someone who is not the owner deletes.
            onDelete: async () => {
              throw dataError('editor.deleteOwner', { kind: 'denied' });
            },
            onCancel: () => {},
          }),
          createElement(GardenSharingPanel, { key: 'sharing', gardenId: 'garden-a', isOwner: false }),
        ]),
      ),
    ),
  );
  assert.equal(document.querySelector('dialog[open] h2').textContent, `Eliminare «${name}»?`);
  assert.match(document.body.textContent, /Solo il proprietario può aggiungere o rimuovere persone/);
  await click('Elimina orto');
  assert.match(document.querySelector('[role="alert"]').textContent, /Solo il proprietario può eliminare questo orto/);
  assert.ok(button('Mantieni orto'));
});

test('catalogue language updates change mixed crop labels without autosaving or rewriting saved snapshots', async () => {
  const original = patternPlan(patternArea('in-row'));
  const translations = original.areas[0].pattern.components.map((entry, index) => ({
    entity: 'crops',
    entry_id: entry.crop.id,
    locale: 'it',
    source_version: entry.crop.typeVersion,
    source_fields: { name: entry.crop.name },
    version: 1,
    fields: { name: `Coltura ${index + 1}` },
  }));
  await openBed({ ...bed, areaPlan: original }, { locale: 'it', translationData: { entries: [], translations } });
  await selectArea();
  assert.match(document.getElementById('selected-area-name').textContent, /Coltura 1/);
  assert.equal(globalThis.__fixture.saves.length, 0);
  // What the database holds once an administrator saved the translation; the save marks the catalogue.
  globalThis.__fixture.translations.translations[0] = {
    ...translations[0],
    version: 2,
    fields: { name: 'Coltura aggiornata' },
  };
  await readCatalogueAgain();
  assert.match(document.getElementById('selected-area-name').textContent, /Coltura aggiornata/);
  assert.deepEqual(canvasProps().plan, original);
  assert.equal(globalThis.__fixture.saves.length, 0);
  await renderEditorLocale('en');
  assert.match(document.getElementById('selected-area-name').textContent, /Crop a/);
  await renderEditorLocale('it');
  await choose('in-row-sequence', 'shifted');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.areas[0].pattern.sequence, 'shifted');
  assert.deepEqual(saved.areas[0].pattern.components, original.areas[0].pattern.components);
});

test('a refused bed resize is told in the reader language, the failure it holds too, and again after a switch', async () => {
  await openBed();
  await click('Back to garden');
  const fit = {
    key: 'planting.validation.fit',
    values: { name: 'Type A', rows: { key: 'planting.validation.withRows', values: { count: 2 } } },
  };
  await act(async () =>
    canvasProps('garden').handlers.onResizeBlocked({ key: 'planting.validation.resizeFit', values: { error: fit } }),
  );
  const banner = () =>
    [...document.querySelectorAll('[role="status"]')]
      .map((node) => node.textContent)
      .find((text) => text.includes('Type A'));
  assert.equal(
    banner(),
    'The areas need more space for their plants and the 5 cm grid. Area Type A: planting does not fit its minimum clearances and the 5 cm grid with 2 rows.',
  );
  // The view keeps the message, so a language switch words it again.
  await renderEditorLocale('it');
  assert.equal(
    banner(),
    'Le aree richiedono più spazio per le piante e la griglia di 5 cm. Area Type A: l’impianto non rispetta le distanze minime dai bordi e la griglia di 5 cm con 2 file.',
  );
});

test(
  'a refusal about an area names its crop in the reader language',
  { todo: 'red: the saved English name' },
  async () => {
    const area = patternArea('single');
    const { crop } = area.pattern;
    const translations = [
      {
        entity: 'crops',
        entry_id: crop.id,
        locale: 'it',
        source_version: crop.typeVersion,
        source_fields: { name: crop.name },
        version: 1,
        fields: { name: 'Carciofo' },
      },
    ];
    await openBed(
      { ...bed, areaPlan: patternPlan(area) },
      { locale: 'it', translationData: { entries: [], translations } },
    );
    await selectArea();
    await type('planting-row-count', '90');
    const alerts = () =>
      [...document.querySelectorAll('[role="alert"], [role="status"]')].map((line) => line.textContent);
    const refusal = () => alerts().find((text) => /l’impianto non rispetta/.test(text));
    assert.match(refusal(), /Area Carciofo: .* con 90 file/);
    await type('planting-row-count', '2');
    assert.equal(refusal(), undefined);
    await click('Torna all’orto');
    const error = { key: 'planting.validation.fit', values: { name: fitName(crop), rows: '' } };
    await act(async () =>
      canvasProps('garden').handlers.onResizeBlocked({ key: 'planting.validation.resizeFit', values: { error } }),
    );
    assert.match(refusal(), /Area Carciofo:/, 'a refused resize of the bed too');
  },
);

// The name of a crop as a message of the layout's checks carries it.
const fitName = ({ id, name, typeVersion }) => ({ entity: 'crops', id, name, version: typeVersion });
