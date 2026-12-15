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
} from '../../support/ui/layout-editor.mjs';

const families = [{ id: 'family-a', name: 'Family' }];

beforeEach(() => setRoot(createRoot(document.getElementById('root'))));

// Renders the entry form of one kind; what it saves goes into `saved`.
const render = (kind, saved) =>
  act(async () =>
    root.render(
      createElement(PlantEntryForm, {
        key: kind,
        kind,
        families,
        onSave: async (details) => {
          saved.push(details);
        },
        onCancel() {},
      }),
    ),
  );

test('a border distance off the 5 cm grid shows the app message', async () => {
  await render('plant', []);
  await type('catalogue-entry-name', 'Lettuce');
  await choose('catalogue-family', 'family-a');
  await type('catalogue-border-distance', '12');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.match(document.body.textContent, /steps of 5 cm/);
});

test(
  'a spacing the browser cannot read refuses the save with the app message and focus',
  { todo: 'red: an unreadable spacing reads as empty and saves as no spacing (Stage 2)' },
  async () => {
    const saved = [];
    await render('family', saved);
    await type('catalogue-entry-name', 'Brassicaceae');
    // A browser that cannot read `30cm` reports an empty value and marks the field.
    const spacing = document.getElementById('catalogue-plant-spacing');
    Object.defineProperty(spacing, 'validity', { value: { badInput: true, valid: false } });
    await act(async () => document.querySelector('form').requestSubmit());
    assert.equal(saved.length, 0, 'nothing is saved');
    assert.match(document.querySelector('form [role="alert"]')?.textContent ?? '', /spacing/i);
    assert.equal(document.activeElement, spacing);
  },
);

test('the plant-type catalogue form loads, validates and submits its border-distance property', async () => {
  const saved = [];
  await render('plant', saved);
  assert.equal(document.getElementById('catalogue-border-distance').value, '15');
  await type('catalogue-entry-name', 'Lettuce');
  await choose('catalogue-family', 'family-a');
  await type('catalogue-border-distance', '12');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.equal(saved.length, 0);
  await type('catalogue-border-distance', '25');
  await click('Save entry');
  assert.equal(saved[0].borderDistanceCm, 25);
  await render('family', saved);
  assert.equal(document.getElementById('catalogue-border-distance'), null);
});

test('after a save, a change and a refused save show only the error, not "Catalogue saved."', async () => {
  let calls = 0;
  await act(async () =>
    root.render(
      createElement(PlantEntryForm, {
        kind: 'family',
        families,
        onSave: async () => {
          calls += 1;
          if (calls > 1) throw { code: '23505', message: 'duplicate key' };
        },
        onCancel() {},
      }),
    ),
  );
  const status = () => document.querySelector('form [role="status"]').textContent;
  const alert = () => document.querySelector('form [role="alert"]')?.textContent ?? '';
  await type('catalogue-entry-name', 'Brassicaceae');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.equal(status(), 'Catalogue saved.');
  await type('catalogue-entry-name', 'Family');
  assert.equal(status(), '', 'a change clears the saved message');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.notEqual(alert(), '');
  assert.equal(status(), '');
});
