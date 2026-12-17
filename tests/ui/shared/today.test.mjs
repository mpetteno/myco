/*
 * The app's one clock (src/shared/hooks/useToday.ts): "today" for every part that shows it. It
 * moves at midnight, when the window regains focus and when the page is shown again, and it
 * runs only while a part reads it.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render, unmount } from '../../support/ui/dom.mjs';

// The clock was written after this file: each test loads it.
let clock;

const useToday = async () =>
  (clock ??= await loadModule('src/shared/hooks/useToday.ts', 'today', { external: ['react'] })).useToday;

after(cleanupModules);

function Today({ read, name }) {
  return h('output', { 'data-reader': name }, read());
}

const shown = (name = 'first') => document.querySelector(`[data-reader="${name}"]`).textContent;

const HOUR = 60 * 60 * 1000;

test('today moves at midnight, and again the midnight after', async (t) => {
  const read = await useToday();
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 2, 10, 23, 59, 30) });
  await render(h(Today, { read, name: 'first' }));
  assert.equal(shown(), '2026-03-10');

  await act(async () => t.mock.timers.tick(29_000));
  assert.equal(shown(), '2026-03-10', 'a second before midnight it is still the 10th');
  await act(async () => t.mock.timers.tick(1_000));
  assert.equal(shown(), '2026-03-11');

  await act(async () => t.mock.timers.tick(24 * HOUR));
  assert.equal(shown(), '2026-03-12', 'the clock waits for the next midnight too');
});

test('today moves when the window regains focus and when the page is shown again', async (t) => {
  const read = await useToday();
  const evening = new Date(2026, 2, 10, 23, 30);
  // Only the date is replaced: a computer that slept through midnight ran no timer.
  t.mock.timers.enable({ apis: ['Date'], now: evening });
  await render(h(Today, { read, name: 'first' }));
  assert.equal(shown(), '2026-03-10');

  t.mock.timers.setTime(evening.getTime() + HOUR);
  assert.equal(shown(), '2026-03-10', 'nothing told the page yet');
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.equal(shown(), '2026-03-11');

  t.mock.timers.setTime(evening.getTime() + 25 * HOUR);
  await act(async () => document.dispatchEvent(new window.Event('visibilitychange')));
  assert.equal(shown(), '2026-03-12');
});

test('a part drawn after midnight reads the new day at once', async (t) => {
  const read = await useToday();
  const evening = new Date(2026, 2, 10, 23, 30);
  t.mock.timers.enable({ apis: ['Date'], now: evening });
  await render(h(Today, { read, name: 'first' }));
  await unmount();

  // Nothing read the clock while the day changed.
  t.mock.timers.setTime(evening.getTime() + HOUR);
  await render(h(Today, { read, name: 'first' }));
  assert.equal(shown(), '2026-03-11');
});

test(
  'after a sleep through midnight, today moves within a minute though nothing told the page',
  { todo: 'red: the clock looks again every minute (Stage 6)' },
  async (t) => {
    const read = await useToday();
    const evening = new Date(2026, 2, 10, 23, 30);
    // Only the date is replaced, and the timers are run by hand: a sleeping computer runs none.
    t.mock.timers.enable({ apis: ['Date'], now: evening });
    const nativeSet = globalThis.setTimeout;
    const waiting = [];
    globalThis.setTimeout = (callback, delay, ...rest) => {
      const timer = nativeSet(callback, delay, ...rest);
      if (delay >= 1000) waiting.push({ callback, delay, timer });
      return timer;
    };
    const MINUTE = 60_000;
    // The clock's look that comes next: the last timer of a minute it set.
    const nextLook = () => waiting.findLast((item) => item.delay === MINUTE);
    try {
      await render(h(Today, { read, name: 'first' }));
      assert.equal(shown(), '2026-03-10');

      // The computer wakes an hour later with the window still in front: no focus, no page shown.
      t.mock.timers.setTime(evening.getTime() + HOUR);
      const look = nextLook();
      assert.ok(look, 'the clock looks again within a minute');
      clearTimeout(look.timer);
      await act(async () => look.callback());
      assert.equal(shown(), '2026-03-11');
      assert.notEqual(nextLook(), look, 'and a minute after that');
    } finally {
      globalThis.setTimeout = nativeSet;
      for (const { timer } of waiting) clearTimeout(timer);
    }
  },
);

test('the clock runs one timer for all its readers, and none when nothing reads it', async (t) => {
  const read = await useToday();
  const now = new Date(2026, 2, 10, 18, 0);
  t.mock.timers.enable({ apis: ['Date'], now });
  const nativeSet = globalThis.setTimeout,
    nativeClear = globalThis.clearTimeout,
    listen = window.addEventListener,
    unlisten = window.removeEventListener;
  // The long timers that are waiting, by their delay, and how many listen for the window's focus.
  const waiting = new Map();
  let listeners = 0;
  globalThis.setTimeout = (callback, delay, ...rest) => {
    const timer = nativeSet(callback, delay, ...rest);
    if (delay >= 1000) waiting.set(timer, delay);
    return timer;
  };
  globalThis.clearTimeout = (timer) => {
    waiting.delete(timer);
    nativeClear(timer);
  };
  window.addEventListener = function (type, ...rest) {
    if (type === 'focus') listeners++;
    return listen.call(this, type, ...rest);
  };
  window.removeEventListener = function (type, ...rest) {
    if (type === 'focus') listeners--;
    return unlisten.call(this, type, ...rest);
  };
  try {
    // The page before a part reads the clock: the store of loaded data listens for focus too.
    await render(h('div'));
    const others = listeners;
    assert.equal(waiting.size, 0);

    await render(h('div', null, h(Today, { read, name: 'first' }), h(Today, { read, name: 'second' })));
    assert.deepEqual([shown('first'), shown('second')], ['2026-03-10', '2026-03-10']);
    assert.deepEqual([...waiting.values()], [6 * HOUR], 'one timer, set to the next midnight');
    assert.equal(listeners, others + 1);

    await render(h('div', null, h(Today, { read, name: 'second' })));
    assert.equal(waiting.size, 1, 'the clock runs while one part reads it');
    assert.equal(listeners, others + 1);

    await render(h('div'));
    assert.equal(waiting.size, 0, 'the timer is cleared with the last reader');
    assert.equal(listeners, others);
  } finally {
    globalThis.setTimeout = nativeSet;
    globalThis.clearTimeout = nativeClear;
    window.addEventListener = listen;
    window.removeEventListener = unlisten;
    for (const timer of waiting.keys()) nativeClear(timer);
  }
});
