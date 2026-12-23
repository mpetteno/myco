/*
 * A number field whose value is taken at each key: the text stays as typed until the field is
 * left, and so does the error.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { useState } from 'react';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const { LiveNumberField } = await loadModule('tests/ui/shared/fields-modules.ts', 'fields', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

let setAmount;

// An amount above 0, shown empty at 0 as the bed editor's fields are.
function Amount() {
  const [amount, set] = useState(2);
  setAmount = set;
  return h(LiveNumberField, {
    id: 'amount',
    label: 'Amount',
    value: amount || '',
    error: amount > 0 ? undefined : 'Above 0',
    onChange: (event) => set(Number(event.target.value)),
  });
}

const input = () => document.getElementById('amount');

const type = (text) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input(), text);
    input().dispatchEvent(new window.Event('input', { bubbles: true }));
  });

test('0.5 can be typed key by key, and the error waits until the field is left', async () => {
  await render(h(Amount));
  await act(async () => input().focus());
  for (const text of ['0', '0.5']) {
    await type(text);
    assert.equal(input().value, text);
    assert.equal(input().getAttribute('aria-invalid'), null);
  }
  await type('0');
  await act(async () => input().blur());
  assert.equal(input().getAttribute('aria-invalid'), 'true');
  assert.equal(document.getElementById('amount-error').textContent, 'Above 0');
});

test('a value changed under the text, as Undo does, is shown at once', async () => {
  await render(h(Amount));
  await act(async () => input().focus());
  await type('7');
  await act(async () => setAmount(3));
  assert.equal(input().value, '3');
});
