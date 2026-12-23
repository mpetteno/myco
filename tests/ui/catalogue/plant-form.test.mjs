import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import {
  PlantEntryForm,
  act,
  choose,
  click,
  createElement,
  createRoot,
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
