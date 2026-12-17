/*
 * When a screen reads the garden's records again after a save: the revision a reader is given
 * names the records it knows of, and a change of it reads them again, also for a reader that
 * was not mounted when the save was made.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const { useGardenRecords } = await loadModule('src/features/records/hooks/useGardenRecords.ts', 'garden-records', {
  plugins: [standInPlugin(['recordRepository'])],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

// A screen that shows how many records it has, for the revision it is given.
function Reader({ revision }) {
  const { events } = useGardenRecords('garden-a', revision);
  return h('p', null, events === undefined ? 'reading' : String(events.length));
}

const reads = () => globalThis.__fixture.suggestionReads ?? 0;

// Lets the answers arrive.
const settle = () => act(() => new Promise((resolve) => setImmediate(resolve)));

test(
  'a reader mounted after a save reads the records again, though none was mounted at the save',
  { todo: 'red: a reader mounted later keeps the old records (Stage 5)' },
  async () => {
    globalThis.__fixture = { historyEvents: [] };
    await render(h(Reader, { revision: 'before' }));
    await settle();
    assert.equal(reads(), 1);
    await render(null);
    globalThis.__fixture.historyEvents = [{ id: 'recorded' }];
    await render(h(Reader, { revision: 'after' }));
    await settle();
    assert.equal(reads(), 2, 'the save changed the revision while no reader was mounted');
    assert.equal(document.querySelector('p').textContent, '1');
  },
);

test(
  'two readers given a new revision read the records again once',
  { todo: 'red: each reader reads them again (Stage 5)' },
  async () => {
    globalThis.__fixture = { historyEvents: [] };
    const both = (revision) => h('div', null, h(Reader, { revision }), h(Reader, { revision }));
    await render(both('before'));
    await settle();
    assert.equal(reads(), 1);
    await render(both('after'));
    await settle();
    assert.equal(reads(), 2);
  },
);

test('a reader mounted again with the revision it had reads nothing more', async () => {
  globalThis.__fixture = { historyEvents: [] };
  await render(h(Reader, { revision: 'same' }));
  await settle();
  await render(null);
  await render(h(Reader, { revision: 'same' }));
  await settle();
  assert.equal(reads(), 1);
});
