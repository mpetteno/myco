/*
 * The store over the browser's address: it says which place the address names, goes to a
 * place by adding an entry or by taking the current one's place, follows Back, numbers the
 * entries, and leaves alone what it did not write: the part after the path, and the address
 * of the password link.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { loadModule } from '../../support/loader.mjs';
import '../../support/ui/dom.mjs';

const garden = { screen: 'garden', gardenId: 'garden-a', page: 'inspect', view: 'layout' };
const catalogue = { screen: 'catalogue' };

// Loaded by the first test that needs it.
let loaded;

// A store someone listens to, with the number of times it said the address changed.
async function listening() {
  loaded ??= loadModule('src/shared/navigation/addressStore.ts', 'address-store');
  const { createAddressStore } = await loaded;
  const store = createAddressStore();
  const heard = { count: 0 };
  const stop = store.subscribe(() => heard.count++);
  return { store, heard, stop };
}

// Back and Forward tell the page a task later.
async function moved(move) {
  move();
  await tick();
  await tick();
}

test('going to a place adds an entry and tells the listeners, and Back returns', async (t) => {
  const { store, heard, stop } = await listening();
  t.after(stop);
  assert.deepEqual(store.getSnapshot(), { screen: 'start' });
  const entries = window.history.length;

  store.navigate(garden);
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.deepEqual(store.getSnapshot(), garden);
  assert.equal(store.getSnapshot(), store.getSnapshot(), 'the same place until the address changes');
  assert.equal(window.history.length, entries + 1);
  assert.equal(heard.count, 1);

  store.navigate(garden);
  assert.equal(window.history.length, entries + 1, 'the place it is at adds nothing');

  await moved(() => store.back());
  assert.deepEqual(store.getSnapshot(), { screen: 'start' });
  assert.equal(heard.count, 2);
});

test('taking the place of the current entry adds none and keeps what follows the path', async (t) => {
  window.history.replaceState(null, '', '/?code=abc#state');
  const { store, stop } = await listening();
  t.after(stop);
  const entries = window.history.length;
  store.navigate(garden, 'replace');
  assert.equal(window.location.href, 'http://localhost/g/garden-a?code=abc#state');
  assert.equal(window.history.length, entries);
  store.navigate(catalogue);
  assert.equal(window.location.href, 'http://localhost/catalogue', 'a new entry starts clean');
});

test('the entries are numbered in the order they were made', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  assert.equal(window.history.state.mycoIndex, 0);
  store.navigate(garden);
  store.navigate(catalogue);
  assert.equal(window.history.state.mycoIndex, 2);
  store.navigate({ screen: 'calendar', gardenId: 'garden-a' }, 'replace');
  assert.equal(window.history.state.mycoIndex, 2);
  await moved(() => store.back());
  assert.equal(window.history.state.mycoIndex, 1);
});

test(
  'an entry the store added knows the place it was reached from, and keeps it when replaced',
  { todo: 'red: the screen comes from the address (Stage 5)' },
  async (t) => {
    const { store, stop } = await listening();
    t.after(stop);
    assert.equal(store.getPrevious(), undefined, 'the entry the app was opened on has none');
    store.navigate(garden);
    assert.deepEqual(store.getPrevious(), { screen: 'start' });
    store.navigate(catalogue);
    assert.deepEqual(store.getPrevious(), garden);
    assert.equal(store.getPrevious(), store.getPrevious(), 'the same place until it changes');
    store.navigate({ screen: 'calendar', gardenId: 'garden-a' }, 'replace');
    assert.deepEqual(store.getPrevious(), garden, "taking the entry's place keeps where it was reached from");
    await moved(() => store.back());
    assert.deepEqual(store.getPrevious(), { screen: 'start' });
    await moved(() => window.history.forward());
    assert.deepEqual(store.getPrevious(), garden);
  },
);

test('an entry made by someone else gets the next number, and the place stays the same', async (t) => {
  window.history.replaceState(null, '', '/g/garden-a#access_token=abc');
  const { store, stop } = await listening();
  t.after(stop);
  const place = store.getSnapshot();
  // The sign-in library empties the part after `#` once it has read it, which adds an entry.
  await moved(() => {
    window.location.hash = '';
  });
  assert.equal(window.history.state.mycoIndex, 1);
  assert.equal(store.getSnapshot(), place);
});

test('the address of the password link is left as it is', async (t) => {
  window.history.replaceState(null, '', '/password#access_token=abc&type=recovery');
  const { store, stop } = await listening();
  t.after(stop);
  assert.deepEqual(store.getSnapshot(), { screen: 'password' });
  assert.equal(window.location.href, 'http://localhost/password#access_token=abc&type=recovery');
});

test('a store nobody listens to no longer follows Back', async () => {
  const { store, heard, stop } = await listening();
  store.navigate(garden);
  stop();
  await moved(() => window.history.back());
  assert.equal(heard.count, 1);
});
