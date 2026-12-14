import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { JSDOM } from 'jsdom';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import('react');
const { createRoot } = await import('react-dom/client');

const { GeometryForm } = await loadModule('src/shared/ui/GeometryForm.tsx', 'geometry-form', {
  external: ['react', 'react/jsx-runtime'],
});

let root;

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
});

after(() => {
  dom.window.close();
  cleanupModules();
});

const place = { xCm: 10, yCm: 20, widthCm: 100, lengthCm: 200 };

async function render(value, onSave = () => null) {
  root ??= createRoot(document.getElementById('root'));
  await act(async () =>
    root.render(createElement(GeometryForm, { id: 'bed', value, container: 'garden', gridCm: 5, onSave })),
  );
}

const field = (key) => document.getElementById(`bed-${key}`);

async function type(key, text) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(field(key), text);
    field(key).dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

test('the position fields keep what is typed until the saved position itself changes', async () => {
  await render(place);
  assert.equal(field('xCm').value, '10');
  await type('xCm', '15');

  // The same position in a new object, as after any other change to the bed.
  await render({ ...place });
  assert.equal(field('xCm').value, '15');

  // Moved another way: dragged on the canvas, or an undo.
  await render({ ...place, yCm: 40 });
  assert.equal(field('xCm').value, '10');
  assert.equal(field('yCm').value, '40');
});

test('a saved position is shown as saved, and a refused one stays as typed with its reason', async () => {
  let saved;
  await render(place, (next) => {
    saved = next;
    return null;
  });
  await type('xCm', '15');
  await act(async () =>
    document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })),
  );
  assert.deepEqual(saved, { ...place, xCm: 15 });
  await render(saved);
  assert.equal(field('xCm').value, '15');
  assert.equal(document.querySelector('[role="status"]').textContent, 'Position updated.');

  await type('xCm', '12');
  await act(async () =>
    document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })),
  );
  assert.equal(field('xCm').value, '12');
  assert.notEqual(document.querySelector('[role="alert"]').textContent, '');
});
