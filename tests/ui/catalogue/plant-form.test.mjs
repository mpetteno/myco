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

test(
  'a border distance off the 5 cm grid shows the app message',
  { todo: "red: the plant entry form lets the browser's own check stop the submit (Stage 2)" },
  async () => {
    await render('plant', []);
    await type('catalogue-entry-name', 'Lettuce');
    await choose('catalogue-family', 'family-a');
    await type('catalogue-border-distance', '12');
    await act(async () => document.querySelector('form').requestSubmit());
    assert.match(document.body.textContent, /steps of 5 cm/);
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
