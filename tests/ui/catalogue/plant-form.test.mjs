import assert from 'node:assert/strict';
import { test } from 'node:test';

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

test('the plant-type catalogue form loads, validates and submits its border-distance property', async () => {
  setRoot(createRoot(document.getElementById('root')));
  const saved = [];
  const families = [{ id: 'family-a', name: 'Family' }];
  const render = (kind) =>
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
  await render('plant');
  assert.equal(document.getElementById('catalogue-border-distance').value, '15');
  await type('catalogue-entry-name', 'Lettuce');
  await choose('catalogue-family', 'family-a');
  await type('catalogue-border-distance', '12');
  await act(async () =>
    document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })),
  );
  assert.equal(saved.length, 0);
  assert.match(document.body.textContent, /steps of 5 cm/);
  await type('catalogue-border-distance', '25');
  await click('Save entry');
  assert.equal(saved[0].borderDistanceCm, 25);
  await render('family');
  assert.equal(document.getElementById('catalogue-border-distance'), null);
});
