import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { after, test } from 'node:test';

import { cleanupModules, loadModule, moduleDirectory as directory } from '../../support/loader.mjs';
import { gardensFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement, createRoot, setRoot, unmount } from '../../support/ui/dom.mjs';

const entry = join(directory, 'entry.ts');

writeFileSync(
  entry,
  [
    `export {useGardens} from ${JSON.stringify(resolve('src/features/gardens/hooks/useGardens.ts'))}`,
    `export {AddressProvider} from ${JSON.stringify(resolve('src/shared/navigation/AddressProvider.tsx'))}`,
  ].join('\n'),
);

const { useGardens, AddressProvider } = await loadModule(entry, 'store', {
  plugins: [standInPlugin(['gardenRepository'])],
  external: ['react', 'react/jsx-runtime'],
});

after(cleanupModules);

// The hook reads the open garden from the browser's address, as under the app's shell.
const underAddress = (element) => createElement(AddressProvider, null, element);

test('failed deletion keeps the active garden; success and late refreshes cannot restore a deleted garden', async () => {
  const first = {
      id: 'first',
      ownerId: 'owner',
      name: 'Garden',
      dimensions: { widthCm: 500, lengthCm: 500 },
      beds: [],
      version: 3,
      updatedAt: '2026-11-24',
    },
    second = { ...first, id: 'second', name: 'Other' };
  globalThis.__fixture = gardensFixture({ gardens: [first, second], gardenDeletions: [] });
  let store;
  function Probe() {
    store = useGardens('owner');
    return null;
  }
  const root = setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(underAddress(createElement(Probe))));
  assert.equal(store.active.id, 'first');
  assert.equal(store.gardens.length, 2);
  globalThis.__fixture.failing('deleteGarden', Error('Offline'));
  await act(async () => assert.rejects(store.remove(store.active), /Could not connect\. Check your connection/));
  assert.equal(store.active.id, 'first');
  assert.equal(store.gardens.length, 2);
  let finish;
  globalThis.__fixture.gardenListGate = new Promise((resolve) => {
    finish = resolve;
  });
  let refreshing;
  await act(async () => {
    refreshing = store.refresh();
  });
  globalThis.__fixture.gardenDelete = async () => {};
  await act(async () => store.remove(store.active));
  assert.equal(store.active, null);
  assert.deepEqual(
    store.gardens.map((g) => g.id),
    ['second'],
  );
  await act(async () => {
    finish([first, second]);
    await refreshing;
  });
  assert.deepEqual(
    store.gardens.map((g) => g.id),
    ['second'],
  );
  await act(async () => store.updateListed(first));
  assert.deepEqual(
    store.gardens.map((g) => g.id),
    ['second'],
  );
  await act(async () => store.choose('second'));
  assert.equal(store.active.id, 'second');
});

test('two refreshes answering out of order keep the list of the later one', async () => {
  const garden = (id) => ({
    id,
    ownerId: 'owner',
    name: id,
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [],
    version: 1,
    updatedAt: '2026-11-24',
  });
  globalThis.__fixture = gardensFixture({ gardens: [garden('first')] });
  let store;
  function Probe() {
    store = useGardens('owner');
    return null;
  }
  const root = setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(underAddress(createElement(Probe))));
  const gate = () => {
    let finish;
    globalThis.__fixture.gardenListGate = new Promise((resolve) => {
      finish = resolve;
    });
    return finish;
  };
  const finishOlder = gate();
  let older;
  await act(async () => {
    older = store.refresh();
  });
  const finishNewer = gate();
  let newer;
  await act(async () => {
    newer = store.refresh();
  });
  await act(async () => {
    finishNewer([garden('first'), garden('second')]);
    await newer;
  });
  await act(async () => {
    finishOlder([garden('first')]);
    await older;
  });
  assert.deepEqual(
    store.gardens.map((item) => item.id),
    ['first', 'second'],
  );
  await unmount();
});

test('a reload opens the garden of the address, the plain address the garden that person had open last, and a garden lost says so', async () => {
  window.sessionStorage.clear();
  const first = { id: 'first', name: 'Garden', beds: [] };
  const second = { id: 'second', name: 'Other garden', beds: [] };
  globalThis.__fixture = gardensFixture({ gardens: [first, second] });
  let store;
  function Probe({ owner }) {
    store = useGardens(owner);
    return null;
  }
  async function mount(owner) {
    await unmount();
    const root = setRoot(createRoot(document.getElementById('root')));
    await act(async () => root.render(underAddress(createElement(Probe, { owner }))));
  }

  // Each mount is a reload. At the plain address the first garden opens and gives it its address.
  await mount('owner');
  assert.equal(store.active.id, first.id);
  assert.equal(window.location.pathname, '/g/first');
  await act(async () => store.choose(second.id));
  assert.equal(window.location.pathname, '/g/second');
  await mount('owner');
  assert.equal(store.active.id, second.id);

  // Signing out puts the address back to the start: each person then gets the garden they had open last.
  const startAgain = () => window.history.replaceState(null, '', '/');
  startAgain();
  await mount('someone-else');
  assert.equal(store.active.id, first.id);
  startAgain();
  await mount('owner');
  assert.equal(store.active.id, second.id);
  assert.equal(window.location.pathname, '/g/second');

  // The garden this person had open last is no longer shared. From the plain address it is
  // passed over for the next one, without a word.
  globalThis.__fixture.gardens = [second, first];
  globalThis.__fixture.deniedGardenId = second.id;
  startAgain();
  await mount('owner');
  assert.equal(store.active.id, first.id);
  assert.equal(store.missing, undefined);
  assert.deepEqual(
    store.gardens.map((garden) => garden.id),
    [first.id],
  );

  // Its own address opens no other garden in its place, and the hook says so.
  window.history.replaceState(null, '', '/g/second');
  await mount('owner');
  assert.equal(store.active, null);
  assert.equal(store.missing, 'garden');
  assert.equal(window.location.pathname, '/g/second');

  // A garden that left the list is missing in the same way.
  globalThis.__fixture.deniedGardenId = undefined;
  await act(async () => store.choose(second.id));
  globalThis.__fixture.gardens = [first];
  await mount('owner');
  assert.equal(store.active, null);
  assert.equal(store.missing, 'garden');
});

test('a list read before a garden was opened keeps that garden when it answers after', async () => {
  const garden = (id) => ({ id, ownerId: 'owner', name: id, beds: [], version: 1, updatedAt: '2026-11-24' });
  globalThis.__fixture = gardensFixture({ gardens: [garden('first')] });
  let store;
  function Probe() {
    store = useGardens('owner');
    return null;
  }
  const root = setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(underAddress(createElement(Probe))));
  let finish;
  globalThis.__fixture.gardenListGate = new Promise((resolve) => {
    finish = resolve;
  });
  let refreshing;
  await act(async () => {
    refreshing = store.refresh();
  });
  globalThis.__fixture.gardens.push(garden('new'));
  await act(async () => store.choose('new'));
  await act(async () => {
    finish([garden('first'), garden('shared')]);
    await refreshing;
  });
  assert.deepEqual(
    store.gardens.map((item) => item.id),
    ['first', 'shared', 'new'],
  );
  await unmount();
});

test(
  'the garden the app opens comes from the list just read, with no read of its own',
  { todo: 'red: the garden opened first is read twice (Stage 9)' },
  async () => {
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    const first = { id: 'first', name: 'Garden', version: 3 };
    // Reading the garden by itself is refused, so only the list can answer.
    globalThis.__fixture = gardensFixture({ gardens: [first], deniedGardenId: 'first' });
    let store;
    function Probe() {
      store = useGardens('owner');
      return null;
    }
    const root = setRoot(createRoot(document.getElementById('root')));
    await act(async () => root.render(underAddress(createElement(Probe))));
    assert.deepEqual(store.active, { ...first, beds: [] });
    await unmount();
  },
);
