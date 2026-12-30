/*
 * The page's React root as the harness keeps it (tests/support/ui/dom.mjs): a root stored over
 * one still mounted is refused at once, as the dropped one would keep the test file from ending;
 * over one unmounted it is stored, and `freshRoot` leaves the open page itself.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, container, createElement, createRoot, freshRoot, root, setRoot, unmount } from '../../support/ui/dom.mjs';

const page = (text) => createElement('p', null, text);

async function mount(text) {
  setRoot(createRoot(container()));
  await act(async () => root.render(page(text)));
}

test('a root stored over one still mounted is refused, and says what to do', async () => {
  await mount('first');
  const first = root;
  // Any root: it is refused before anything is asked of it.
  const second = { render() {}, unmount() {} };
  assert.throws(() => setRoot(second), { message: /A page is still mounted\. Unmount it before mounting another/ });
  assert.equal(root, first, 'the first page is still the one stored');
});

test('a root is stored over one the test unmounted itself, and after unmount', async () => {
  await mount('first');
  await act(async () => root.unmount());
  await mount('second');
  assert.equal(container().textContent, 'second');
  await unmount();
  await mount('third');
  assert.equal(container().textContent, 'third');
});

test('freshRoot leaves the page that is open before it makes the next root', async () => {
  await mount('first');
  const first = root;
  await freshRoot();
  assert.notEqual(root, first);
  assert.equal(container().textContent, '', 'the first page is unmounted');
  await act(async () => root.render(page('second')));
  assert.equal(container().textContent, 'second');
});
