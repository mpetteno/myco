/*
 * When a screen reads the garden's records again: a save marks them in the person's store, and
 * every reader reads them again once, also one that was not mounted when they were marked.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement as h, queries, render } from '../../support/ui/dom.mjs';

const { useGardenRecords } = await loadModule('src/features/records/hooks/useGardenRecords.ts', 'garden-records', {
  plugins: [standInPlugin(['recordRepository'])],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

// A screen that shows how many records it has.
function Reader() {
  const { events } = useGardenRecords('garden-a');
  return h('p', null, events === undefined ? 'reading' : String(events.length));
}

const reads = () => globalThis.__fixture.suggestionReads ?? 0;

// What a save of the garden's records does to the store.
const marked = () => act(() => queries().invalidateQueries({ queryKey: ['garden', 'garden-a', 'records'] }));

// Lets the answers arrive.
const settle = () => act(() => new Promise((resolve) => setImmediate(resolve)));

test('a reader mounted after a save reads the records again, though none was mounted at the save', async () => {
  globalThis.__fixture = { historyEvents: [] };
  await render(h(Reader));
  await settle();
  assert.equal(reads(), 1);
  await render(null);
  globalThis.__fixture.historyEvents = [{ id: 'recorded' }];
  await marked();
  await render(h(Reader));
  await settle();
  assert.equal(reads(), 2, 'the save marked the records while no reader was mounted');
  assert.equal(document.querySelector('p').textContent, '1');
});

test('two readers read the records again once after a save', async () => {
  globalThis.__fixture = { historyEvents: [] };
  await render(h('div', null, h(Reader), h(Reader)));
  await settle();
  assert.equal(reads(), 1);
  await marked();
  await settle();
  assert.equal(reads(), 2);
});

test('a reader mounted again with nothing saved reads nothing more', async () => {
  globalThis.__fixture = { historyEvents: [] };
  await render(h(Reader));
  await settle();
  await render(null);
  await render(h(Reader));
  await settle();
  assert.equal(reads(), 1);
});
