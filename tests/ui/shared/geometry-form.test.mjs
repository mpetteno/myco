import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement } from '../../support/ui/dom.mjs';
import { renderInWorkspace } from '../../support/ui/navigation.mjs';

const m = await loadModule('tests/ui/shared/geometry-form-modules.ts', 'geometry-form', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

const { GeometryForm } = m;

// The form asks before a typed place is left, through the workspace's navigation.
const mount = renderInWorkspace(m);

after(cleanupModules);

const place = { xCm: 10, yCm: 20, widthCm: 100, lengthCm: 200 };

async function render(value, onSave = () => null, props = {}) {
  await mount(createElement(GeometryForm, { id: 'bed', value, container: 'garden', gridCm: 5, onSave, ...props }));
}

const field = (key) => document.getElementById(`bed-${key}`);

async function type(key, text) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(field(key), text);
    field(key).dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

test(
  'a position field being typed keeps what is typed while the others follow the saved position',
  { todo: 'red: found in the review of 8e' },
  async () => {
    await render(place);
    assert.equal(field('xCm').value, '10');
    await type('xCm', '15');

    // The same position in a new object, as after any other change to the bed.
    await render({ ...place });
    assert.equal(field('xCm').value, '15');

    // Moved another way: dragged on the canvas, or an undo.
    await render({ ...place, yCm: 40 });
    assert.equal(field('xCm').value, '15');
    assert.equal(field('yCm').value, '40');
  },
);

test('a saved position is shown as saved, and a refused one stays as typed with its reason', async () => {
  let saved;
  await render(place, (next) => {
    saved = next;
    return null;
  });
  await type('xCm', '15');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.deepEqual(saved, { ...place, xCm: 15 });
  await render(saved);
  assert.equal(field('xCm').value, '15');
  assert.equal(document.querySelector('[role="status"]').textContent, 'Position updated.');

  await render(saved, () => ({ key: 'editor.bedOverlap' }));
  await type('xCm', '20');
  await act(async () => document.querySelector('form').requestSubmit());
  assert.equal(field('xCm').value, '20');
  assert.notEqual(document.querySelector('[role="alert"]').textContent, '');
});

const submit = () => act(async () => document.querySelector('form').requestSubmit());

const status = () => document.querySelector('[role="status"]').textContent;

const noteOf = (key) => document.getElementById(`bed-${key}-error`)?.textContent;

test('a size or a position off the grid is rounded, and the form says which', async () => {
  const saved = [];
  const save = (next) => {
    saved.push(next);
    return null;
  };
  await render(place, save, { size: true });
  await type('lengthCm', '83');
  await submit();
  assert.deepEqual(saved.at(-1), { ...place, lengthCm: 85 });
  assert.equal(status(), 'Saved. Length rounded to 85 cm.');
  assert.equal(field('lengthCm').value, '85');
  // Two of them, where the rounded values are the ones already saved: the fields still show them.
  await type('xCm', '11');
  await type('widthCm', '99');
  await submit();
  assert.deepEqual(saved.at(-1), { ...place, lengthCm: 85 });
  assert.equal(status(), 'Saved. Distance from the left rounded to 10 cm. Width rounded to 100 cm.');
  assert.deepEqual([field('xCm').value, field('widthCm').value], ['10', '100']);
  await type('widthCm', '110');
  assert.equal(status(), '');
  await submit();
  assert.equal(status(), 'Position and size updated.');
});

test('only the field at fault is marked, and it takes the focus', async () => {
  await render(place, () => assert.fail('nothing to save'), { size: true });
  await type('yCm', '-5');
  await type('widthCm', '2');
  await submit();
  assert.deepEqual(['xCm', 'yCm', 'widthCm', 'lengthCm'].map(noteOf), [
    undefined,
    'Enter 0 cm or more.',
    'Enter at least 5 cm.',
    undefined,
  ]);
  assert.equal(document.activeElement, field('yCm'));
  await type('yCm', '5');
  assert.equal(noteOf('yCm'), undefined, 'a corrected field loses its mark');
});
