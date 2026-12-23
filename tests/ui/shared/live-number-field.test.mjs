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
  return h(
    'div',
    {},
    h(LiveNumberField, {
      id: 'amount',
      label: 'Amount',
      value: amount || '',
      error: amount > 0 ? undefined : 'Above 0',
      onChange: (event) => set(Number(event.target.value)),
    }),
    h('output', { id: 'held' }, amount),
  );
}

const input = () => document.getElementById('amount');

const type = (text) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input(), text);
    input().dispatchEvent(new window.Event('input', { bubbles: true }));
  });

const leave = () =>
  act(async () => {
    input().blur();
    await afterPress();
  });

const afterPress = () => new Promise((done) => setTimeout(done));

// Text that is no number yet, such as "2.": the browser gives an empty value and says it is bad input.
const typeUnfinished = async () => {
  Object.defineProperty(input(), 'validity', { value: { badInput: true }, configurable: true });
  await type('');
  delete input().validity;
};

test('0.5 can be typed key by key, and the error waits until the field is left', async () => {
  await render(h(Amount));
  await act(async () => input().focus());
  for (const text of ['0', '0.5']) {
    await type(text);
    assert.equal(input().value, text);
    assert.equal(input().getAttribute('aria-invalid'), null);
  }
  await type('0');
  await leave();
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

test('text that is no number yet changes nothing, so 2.5 is not read as 25', { todo: 'red: reset' }, async () => {
  await render(h(Amount));
  await act(async () => input().focus());
  await type('4');
  await typeUnfinished();
  assert.equal(input().value, '', 'the text of the browser is left alone');
  assert.equal(document.getElementById('held').textContent, '4');
  await type('4.5');
  assert.equal(input().value, '4.5');
  await typeUnfinished();
  await leave();
  assert.equal(input().value, '4.5', 'left unfinished, the field shows the value it holds');
});

test('the error waits for the end of the press that left the field', { todo: 'red: at once' }, async () => {
  await render(h(Amount));
  await act(async () => input().focus());
  await type('0');
  await act(async () => {
    document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    input().blur();
    await afterPress();
  });
  assert.equal(input().getAttribute('aria-invalid'), null, 'nothing moves under the pointer');
  await act(async () => {
    document.body.dispatchEvent(new window.Event('pointerup', { bubbles: true }));
    await afterPress();
  });
  assert.equal(input().getAttribute('aria-invalid'), 'true');
});

test('the error is announced when the field is left', { todo: 'red: silent' }, async () => {
  await render(h(Amount));
  const line = document.querySelector('[role="status"]');
  assert.equal(line?.textContent, '', 'the line is there before it has anything to say');
  await act(async () => input().focus());
  await type('0');
  await leave();
  assert.equal(line.textContent, 'Above 0');
});
