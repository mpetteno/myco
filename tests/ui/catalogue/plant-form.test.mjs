import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { labelled } from '../../support/ui/dom.mjs';
import {
  PlantEntryForm,
  act,
  choose,
  click,
  createElement,
  createRoot,
  I18nProvider,
  root,
  setRoot,
  type,
  WorkspaceNavigationProvider,
} from '../../support/ui/layout-editor.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

const families = [{ id: 'family-a', name: 'Family' }];

// Every test starts with nothing saved; a save is logged in the fixture's `writes`.
beforeEach(() => {
  globalThis.__fixture = { writes: [] };
  setRoot(createRoot(document.getElementById('root')));
});

// What the form saved, in order.
const saved = () => globalThis.__fixture.writes.map((write) => write.details);

// Renders the entry form of one kind.
const render = (kind) =>
  act(async () =>
    root.render(
      inWorkspace(
        { WorkspaceNavigationProvider },
        createElement(PlantEntryForm, { key: kind, kind, families, onCancel() {} }),
      ),
    ),
  );

test('a border distance off the 5 cm grid shows the app message', async () => {
  await render('crop');
  await type('catalogue-entry-name', 'Lettuce');
  await choose('catalogue-family', 'family-a');
  await type('catalogue-border-distance', '12');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.equal(document.getElementById('catalogue-border-distance-error').textContent, 'Enter a multiple of 5.');
});

test('a spacing the browser cannot read refuses the save with the app message and focus', async () => {
  await render('family');
  await type('catalogue-entry-name', 'Brassicaceae');
  // A browser that cannot read `30cm` reports an empty value and marks the field.
  const spacing = document.getElementById('catalogue-plant-spacing');
  Object.defineProperty(spacing, 'validity', { value: { badInput: true, valid: false } });
  await act(async () => document.querySelector('form').requestSubmit());
  assert.equal(saved().length, 0, 'nothing is saved');
  assert.equal(document.getElementById('catalogue-plant-spacing-error').textContent, 'Enter a number.');
  assert.equal(document.activeElement, spacing);
});

test('the crop form loads, validates and submits its border-distance property', async () => {
  await render('crop');
  assert.equal(document.getElementById('catalogue-border-distance').value, '15');
  await type('catalogue-entry-name', 'Lettuce');
  await choose('catalogue-family', 'family-a');
  await type('catalogue-border-distance', '12');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.equal(saved().length, 0);
  await type('catalogue-border-distance', '25');
  await click('Save entry');
  assert.equal(saved()[0].borderDistanceCm, 25);
  await render('family');
  assert.equal(document.getElementById('catalogue-border-distance'), null);
});

test('after a save, a change and a refused save show only the error, not "Catalogue saved."', async () => {
  await render('family');
  const status = () => document.querySelector('form [role="status"]').textContent;
  const alert = () => document.querySelector('form [role="alert"]')?.textContent ?? '';
  await type('catalogue-entry-name', 'Brassicaceae');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.equal(status(), 'Catalogue saved.');
  await type('catalogue-entry-name', 'Family');
  assert.equal(status(), '', 'a change clears the saved message');
  globalThis.__fixture.saveError = '23505';
  await act(async () => document.querySelector('form').requestSubmit());
  assert.notEqual(alert(), '');
  assert.equal(status(), '');
});

const carrot = {
  id: 'carrot',
  name: 'Carrot',
  notes: 'Sow thinly.',
  version: 1,
  familyId: 'family-a',
  plantSpacingCm: 5,
  rowSpacingCm: 30,
  borderDistanceCm: 10,
};

const italian = {
  entity: 'crops',
  entry_id: carrot.id,
  locale: 'it',
  source_version: 1,
  source_fields: { name: carrot.name, notes: carrot.notes },
  version: 1,
  fields: { name: 'Carota', notes: 'Seminare rado.' },
};

// The form of the saved carrot, read in Italian.
async function renderCarrot() {
  globalThis.__fixture = { writes: [], translations: { entries: [], translations: [italian] } };
  const form = createElement(PlantEntryForm, { kind: 'crop', families, current: carrot, onCancel() {} });
  await act(async () =>
    root.render(createElement(I18nProvider, { locale: 'it' }, inWorkspace({ WorkspaceNavigationProvider }, form))),
  );
}

const field = () => document.getElementById('catalogue-entry-name').value;
const submit = () => act(async () => document.querySelector('form').requestSubmit());
const translationWrites = () => globalThis.__fixture.writes.filter((write) => write.table === 'catalogue_translations');

test('in Italian the fields hold the Italian text', async () => {
  await renderCarrot();
  assert.equal(field(), 'Carota');
});

test('in Italian a save writes the Italian text and leaves the original', async () => {
  await renderCarrot();
  await type('catalogue-entry-name', 'Carota dolce');
  await submit();
  assert.equal(saved()[0].name, 'Carrot');
  assert.equal(saved()[0].notes, 'Sow thinly.');
  assert.deepEqual(
    translationWrites().map((write) => [write.entry, write.changes.map((change) => [change.locale, change.fields])]),
    [
      [
        { entity: 'crops', entry_id: 'carrot', source_version: 2 },
        [['it', { name: 'Carota dolce', notes: 'Seminare rado.' }]],
      ],
    ],
  );
  assert.equal(field(), 'Carota dolce');
});

test('text that could not be saved stays typed, the form says so and the next save writes it', async () => {
  await renderCarrot();
  await type('catalogue-entry-name', 'Carota dolce');
  globalThis.__fixture.translationError = '40001';
  await submit();
  assert.match(document.querySelector('form [role="alert"]').textContent, /il testo nella tua lingua no/);
  assert.equal(field(), 'Carota dolce');
  assert.equal(translationWrites().length, 0);
  globalThis.__fixture.translationError = null;
  await submit();
  assert.equal(translationWrites().length, 1);
  assert.equal(document.querySelector('form [role="alert"]')?.textContent ?? '', '');
});

const manureNote = 'Note its green manure before its own crops';
const described = (control) => document.getElementById(control.getAttribute('aria-describedby')).textContent;

// Ticks or unticks a tick, as a person does.
const tick = (control) => act(async () => control.click());

// The form of a saved family, in English or in Italian.
const renderFamily = (current, locale = 'en') =>
  act(async () =>
    root.render(
      createElement(
        I18nProvider,
        { locale },
        inWorkspace(
          { WorkspaceNavigationProvider },
          createElement(PlantEntryForm, { kind: 'family', families, current, onCancel() {} }),
        ),
      ),
    ),
  );

const brassicas = {
  id: 'family-b',
  name: 'Brassicaceae',
  notes: '',
  version: 3,
  plantSpacingCm: null,
  rowSpacingCm: null,
};

test('the note of a family’s green manure is a tick that says what it is for', async () => {
  await render('family');
  assert.equal(labelled(manureNote).type, 'checkbox');
  assert.equal(
    described(labelled(manureNote)),
    'Advice adds a note when a green manure of this family grew before a crop of the same family.',
  );
});

test('a new family does not note its green manure until the tick is on, and the tick is saved with it', async () => {
  await render('family');
  assert.equal(labelled(manureNote).checked, false);
  await type('catalogue-entry-name', 'Any name at all');
  await submit();
  assert.equal(saved()[0].greenManureNote, false, 'a family is saved with the tick off, whatever its name');
  await tick(labelled(manureNote));
  await submit();
  assert.equal(saved()[1].greenManureNote, true);
  assert.equal(labelled(manureNote).checked, true, 'the form stands on what it saved');
});

test('a family opens with its own tick, and the tick taken off is saved', async () => {
  await renderFamily({ ...brassicas, greenManureNote: true });
  assert.equal(labelled(manureNote).checked, true);
  await tick(labelled(manureNote));
  await submit();
  const { details, current } = globalThis.__fixture.writes.at(-1);
  assert.equal(details.greenManureNote, false);
  assert.equal(details.name, 'Brassicaceae', 'the name is as it was');
  assert.equal(current.id, 'family-b');
});

test('a crop and a cultivar have no tick for the green manure: it is the family’s', async () => {
  await render('crop');
  assert.throws(() => labelled(manureNote), /No field labelled/);
  await type('catalogue-entry-name', 'Mustard');
  await choose('catalogue-family', 'family-a');
  await submit();
  assert.equal('greenManureNote' in saved()[0], false);
});

test('in Italian the tick says Segnala il suo sovescio, with what Consigli does with it', async () => {
  await renderFamily({ ...brassicas, greenManureNote: true }, 'it');
  const control = labelled('Segnala il suo sovescio prima delle sue colture');
  assert.equal(control.checked, true);
  assert.equal(
    described(control),
    'Consigli aggiunge una nota quando un sovescio di questa famiglia è cresciuto prima di una coltura della stessa famiglia.',
  );
});
