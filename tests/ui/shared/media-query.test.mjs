/*
 * The two hooks that say how wide the window is, for a phone layout and for a side panel that
 * stays open: each follows its media query as the window changes.
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render, unmount } from '../../support/ui/dom.mjs';

const external = { external: ['react'] };
const { usePhoneLayout } = await loadModule('src/shared/hooks/usePhoneLayout.ts', 'phone-layout', external);
const { useWideLayout } = await loadModule('src/shared/hooks/useWideLayout.ts', 'wide-layout', external);

after(cleanupModules);

const nativeMatchMedia = window.matchMedia;

afterEach(() => {
  window.matchMedia = nativeMatchMedia;
});

// A window of `width` px for the page: `matchMedia` answers the width queries the app writes,
// and `resize` changes the width and tells whoever listens. `listening` counts them.
function fakeWindow(width) {
  const listeners = new Set();
  // A part of a query holds when each of its conditions is about the width and holds: the
  // window is tall, upright and has a mouse, so a condition about anything else does not.
  const matches = (query) =>
    query.split(',').some((part) =>
      part.split(' and ').every((condition) => {
        const [, side, px] = /^\((min|max)-width: (\d+)px\)$/.exec(condition.trim()) ?? [];
        return side !== undefined && (side === 'min' ? width >= Number(px) : width <= Number(px));
      }),
    );
  window.matchMedia = (query) => ({
    get matches() {
      return matches(query);
    },
    addEventListener: (type, listener) => type === 'change' && listeners.add(listener),
    removeEventListener: (type, listener) => type === 'change' && listeners.delete(listener),
  });
  return {
    resize(next) {
      width = next;
      for (const listener of listeners) listener({ matches: true });
    },
    get listening() {
      return listeners.size;
    },
  };
}

function Layout() {
  return h('output', null, `${usePhoneLayout() ? 'phone' : 'not a phone'}, ${useWideLayout() ? 'wide' : 'narrow'}`);
}

const shown = () => document.querySelector('output').textContent;

test('a part follows the query when the window changes', async () => {
  const page = fakeWindow(1280);
  await render(h(Layout));
  assert.equal(shown(), 'not a phone, wide');

  await act(async () => page.resize(800));
  assert.equal(shown(), 'not a phone, narrow');
  await act(async () => page.resize(639));
  assert.equal(shown(), 'phone, narrow');
  await act(async () => page.resize(1024));
  assert.equal(shown(), 'not a phone, wide');
});

test('a part reads the window it is drawn in, and stops listening when it goes', async () => {
  const first = fakeWindow(400);
  await render(h(Layout));
  assert.equal(shown(), 'phone, narrow');
  assert.equal(first.listening, 2);
  await unmount();
  assert.equal(first.listening, 0);

  // Another window, as a test that emulates a phone makes one: nothing is kept from the first.
  const second = fakeWindow(1280);
  await render(h(Layout));
  assert.equal(shown(), 'not a phone, wide');
  await act(async () => first.resize(300));
  assert.equal(shown(), 'not a phone, wide');
  await act(async () => second.resize(300));
  assert.equal(shown(), 'phone, narrow');
});

test(
  'the parts that ask one query share one listener',
  { todo: 'red: one listener for each query, not for each reader (Stage 6)' },
  async () => {
    const page = fakeWindow(1280);
    await render(h('div', null, h(Layout), h(Layout), h(Layout)));
    assert.equal(page.listening, 2, 'three parts, two queries, two listeners');

    await act(async () => page.resize(500));
    assert.deepEqual(
      [...document.querySelectorAll('output')].map((part) => part.textContent),
      ['phone, narrow', 'phone, narrow', 'phone, narrow'],
    );

    await render(h('div', null, h(Layout)));
    assert.equal(page.listening, 2, 'the listeners stay while one part asks');
    await unmount();
    assert.equal(page.listening, 0);
  },
);

test('where the browser has no media queries, the window is neither a phone nor wide', async () => {
  window.matchMedia = undefined;
  await render(h(Layout));
  assert.equal(shown(), 'not a phone, narrow');
});
