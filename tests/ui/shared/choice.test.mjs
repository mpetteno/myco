/*
 * The kit's selects as a typed choice: given the list of values a person may choose, a select
 * hands its handler one of them, and nothing else.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const fields = await loadModule('tests/ui/shared/fields-modules.ts', 'choice', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const red = (what) => ({ todo: `red: ${what} (Stage 6)` });

const units = ['g', 'kg'];

// What a person chooses in the select: the browser sets the value and tells the page.
async function choose(select, value) {
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
}

// The select of `kind` with one option outside its list, and what its handlers were given.
async function drawn(kind, props = {}) {
  const chosen = [];
  const changed = [];
  await render(
    h(
      fields[kind],
      {
        id: 'unit',
        label: 'Unit',
        'aria-label': 'Unit',
        value: 'g',
        values: units,
        onChoose: (value) => chosen.push(value),
        onChange: (event) => changed.push(event.target.value),
        ...props,
      },
      h('option', { value: 'g' }, 'g'),
      h('option', { value: 'kg' }, 'kg'),
      h('option', { value: 'lb' }, 'lb'),
    ),
  );
  return { select: document.querySelector('select'), chosen, changed };
}

for (const kind of ['SelectField', 'Select']) {
  test(`${kind} hands its handler a value of its list`, red('a select has no list of values'), async () => {
    const { select, chosen } = await drawn(kind);
    await choose(select, 'kg');
    assert.deepEqual(chosen, ['kg']);
    assert.equal(select.hasAttribute('values'), false, 'the list is not written on the element');
  });

  test(`${kind} does not hand on a value outside its list`, async () => {
    const { select, chosen, changed } = await drawn(kind);
    await choose(select, 'lb');
    assert.deepEqual(chosen, []);
    assert.deepEqual(changed, ['lb'], 'a handler for the event itself still hears it');
  });
}

test('a select without a list is the plain control', async () => {
  const { select, chosen, changed } = await drawn('SelectField', { values: undefined, onChoose: undefined });
  await choose(select, 'lb');
  assert.deepEqual(chosen, []);
  assert.deepEqual(changed, ['lb']);
});
