/*
 * The mouse wheel over a number field that has the focus: a browser would step its value, so the
 * field lets the focus go while the wheel turns, and takes it back.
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

// Not awaited: on a busy computer the task that gives the focus back could come before the check.
const turnWheelOver = (input) =>
  act(() => void input.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, deltaY: 40 })));

const nextTask = () => act(() => new Promise((resolve) => setTimeout(resolve)));

for (const [kind, field] of [
  ['NumberField', () => h(NumberField, { id: 'field', label: 'Width', defaultValue: 120 })],
  [
    'CountField',
    () => h(CountField, { id: 'field', label: 'Plants', count: 12, minimum: 0, maximum: 50, onCount() {} }),
  ],
])
  test(`${kind}: the field is not focused while the wheel turns, keeps its value and takes the focus back`, async () => {
    await render(field());
    const input = document.querySelector('input');
    const { value } = input;
    input.focus();
    assert.equal(document.activeElement, input);
    turnWheelOver(input);
    assert.notEqual(document.activeElement, input);
    assert.equal(input.value, value);
    await nextTask();
    assert.equal(document.activeElement, input);
  });

test('the wheel does not take the focus back from what was focused since', async () => {
  await render(h('div', null, h(NumberField, { id: 'field', label: 'Width', defaultValue: 120 }), h('button')));
  const input = document.querySelector('input');
  input.focus();
  turnWheelOver(input);
  document.querySelector('button').focus();
  await nextTask();
  assert.equal(document.activeElement, document.querySelector('button'));
});

test('every number input of the app keeps its value when the wheel turns', () => {
  const inputs = sourceFiles('src').flatMap((path) =>
    [...readSource(path).matchAll(/<(?:input|TextField)\b[^]*?\/>/g)]
      .filter(([text]) => text.includes('type="number"'))
      .map(([text]) => ({ path, text })),
  );
  assert.ok(inputs.length > 2);
  assert.deepEqual(
    inputs.filter(({ text }) => !text.includes('onWheel={keepValueOnWheel}')).map(({ path }) => path),
    [],
  );
});
