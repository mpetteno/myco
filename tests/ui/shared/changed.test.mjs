import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement, render } from '../../support/ui/dom.mjs';

const { useLayoutEffect, useState } = await import('react');
const { useChanged } = await loadModule('src/shared/hooks/useChanged.ts', 'changed', { external: ['react'] });

after(cleanupModules);

// A note that belongs to its owner: it is emptied when the owner changes. `shown` lists what reached the page.
function Note({ owner, shown }) {
  const [text, setText] = useState('');
  if (useChanged([owner])) setText('');
  useLayoutEffect(() => {
    shown.push(`${owner}:${text}`);
  });
  return createElement('button', { onClick: () => setText('typed') }, `${owner}:${text}`);
}

test('state put back in answer to a change never reaches the page with its old value', async () => {
  const shown = [];
  await render(createElement(Note, { owner: 'first bed', shown }));
  await act(async () => document.querySelector('button').click());
  assert.equal(document.querySelector('button').textContent, 'first bed:typed');

  await render(createElement(Note, { owner: 'second bed', shown }));

  assert.equal(document.querySelector('button').textContent, 'second bed:');
  assert.deepEqual(shown, ['first bed:', 'first bed:typed', 'second bed:']);
});

test('a change is reported once, and never in the first render or for equal values', async () => {
  const reports = [];
  function Watcher({ values }) {
    reports.push(useChanged(values));
    return null;
  }
  const bed = { id: 'bed' };

  await render(createElement(Watcher, { values: ['a', bed, Number.NaN] }));
  await render(createElement(Watcher, { values: ['a', bed, Number.NaN] }));
  assert.deepEqual(reports, [false, false]);

  // The render that sees the change is thrown away; the one that replaces it sees none.
  await render(createElement(Watcher, { values: ['a', { id: 'bed' }, Number.NaN] }));
  assert.deepEqual(reports, [false, false, true, false]);

  await render(createElement(Watcher, { values: ['a'] }));
  assert.deepEqual(reports, [false, false, true, false, true, false]);
});
