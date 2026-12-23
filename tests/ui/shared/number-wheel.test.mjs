/*
 * The mouse wheel over a number field that has the focus: a browser would step its value, so the
 * field gives the focus up and the page scrolls.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { readSource, sourceFiles } from '../../support/source-tree.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const { NumberField, CountField } = await loadModule('tests/ui/shared/fields-modules.ts', 'fields', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const turnWheelOver = (input) =>
  act(async () => input.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, deltaY: 40 })));

for (const [kind, field] of [
  ['NumberField', () => h(NumberField, { id: 'field', label: 'Width', defaultValue: 120 })],
  [
    'CountField',
    () => h(CountField, { id: 'field', label: 'Plants', count: 12, minimum: 0, maximum: 50, onCount() {} }),
  ],
])
  test(`${kind}: the wheel leaves the field, which keeps its value`, async () => {
    await render(field());
    const input = document.querySelector('input');
    const { value } = input;
    input.focus();
    assert.equal(document.activeElement, input);
    await turnWheelOver(input);
    assert.notEqual(document.activeElement, input);
    assert.equal(input.value, value);
  });

test('every number input of the app gives the focus up to the wheel', () => {
  const inputs = sourceFiles('src').flatMap((path) =>
    [...readSource(path).matchAll(/<(?:input|TextField)\b[^]*?\/>/g)]
      .filter(([text]) => text.includes('type="number"'))
      .map(([text]) => ({ path, text })),
  );
  assert.ok(inputs.length > 2);
  assert.deepEqual(
    inputs.filter(({ text }) => !text.includes('onWheel={leaveOnWheel}')).map(({ path }) => path),
    [],
  );
});
