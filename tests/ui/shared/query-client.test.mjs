/*
 * The store of loaded data and its one policy (src/app/queryClient.ts): how long garden and
 * catalogue data are trusted, what a window focus reads again, which failed read is tried
 * once more, and that nothing waits for the network. Read through the library's own observer,
 * as a screen's hook reads. See docs/architecture.md, "Loaded data".
 */

import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { MutationObserver, onlineManager, QueryObserver, useQueryClient } from '@tanstack/react-query';

import { loadModule } from '../../support/loader.mjs';
import * as page from '../../support/ui/dom.mjs';

const { createElement: h, render } = page;
const external = ['react', 'react-dom', 'react/jsx-runtime'];

// The factory and the provider App.tsx mounts, built as the app builds them.
const load = async () => ({
  ...(await loadModule('src/app/queryClient.ts', 'query-client')),
  ...(await loadModule('src/app/AccountQueries.tsx', 'account-queries', { external })),
});

const minute = 60_000;
const start = Date.parse('2026-05-01T10:00:00Z');

const made = [];

afterEach(() => {
  for (const client of made.splice(0)) {
    client.unmount();
    client.clear();
  }
  onlineManager.setOnline(true);
});

// A store as the app makes it and its provider mounts it; retries on unless the test says otherwise.
async function store(options) {
  const { createQueryClient } = await load();
  const client = createQueryClient(options);
  client.mount();
  made.push(client);
  return client;
}

// A screen that reads `key` and shows what it was last told. `stop` is the screen closing.
function screen(client, key, read) {
  const observer = new QueryObserver(client, { queryKey: key, queryFn: read });
  const shown = { result: observer.getCurrentResult() };
  shown.stop = observer.subscribe((result) => Object.assign(shown, { result }));
  return shown;
}

// Lets answers arrive. Not a timer, so a test that holds the clock still moves on.
const settle = () => new Promise((resolve) => setImmediate(resolve));

const focus = async () => {
  window.dispatchEvent(new window.Event('focus'));
  await settle();
};

const counted = (answer = 'data') => {
  const read = async () => {
    read.count++;
    return typeof answer === 'function' ? answer(read.count) : answer;
  };
  read.count = 0;
  return read;
};

const lostConnection = () => new TypeError('Failed to fetch');

test('garden data is read again when the window gets its focus back, once it is a minute old', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const read = counted();
  const { stop } = screen(await store(), ['garden', 'garden-a', 'records'], read);
  t.after(stop);
  await settle();
  assert.equal(read.count, 1);
  await focus();
  assert.equal(read.count, 1, 'a focus right after the read');
  t.mock.timers.setTime(start + minute - 1);
  await focus();
  assert.equal(read.count, 1, 'a focus within the minute');
  t.mock.timers.setTime(start + minute + 1);
  await focus();
  assert.equal(read.count, 2);
});

test('catalogue data is never read again on focus; after an hour, a screen that needs it reads it behind what is shown', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const client = await store();
  const read = counted((count) => `answer ${count}`);
  const first = screen(client, ['catalogue', 'plants'], read);
  t.after(first.stop);
  await settle();
  t.mock.timers.setTime(start + 59 * minute);
  const within = screen(client, ['catalogue', 'plants'], read);
  await settle();
  within.stop();
  assert.equal(read.count, 1, 'another screen within the hour');
  t.mock.timers.setTime(start + 3 * 60 * minute);
  await focus();
  assert.equal(read.count, 1, 'a focus hours later');
  const later = screen(client, ['catalogue', 'plants'], read);
  t.after(later.stop);
  assert.equal(later.result.data, 'answer 1', 'the screen opens on what was loaded');
  await settle();
  assert.equal(read.count, 2);
  assert.equal(later.result.data, 'answer 2');
});

test('garden data nobody reads is kept five minutes; catalogue data for the session', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start });
  const client = await store();
  for (const key of [
    ['garden', 'garden-a', 'records'],
    ['catalogue', 'plants'],
  ]) {
    const { stop } = screen(client, key, counted());
    await settle();
    stop();
  }
  t.mock.timers.tick(5 * minute - 1);
  assert.equal(client.getQueryData(['garden', 'garden-a', 'records']), 'data');
  t.mock.timers.tick(1);
  assert.equal(client.getQueryData(['garden', 'garden-a', 'records']), undefined);
  t.mock.timers.tick(24 * 60 * minute);
  assert.equal(client.getQueryData(['catalogue', 'plants']), 'data');
});

test('a read that got no answer is tried once more after a second; a refusal is not tried again', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start });
  const client = await store();
  const unanswered = counted(() => Promise.reject(lostConnection()));
  const first = screen(client, ['garden', 'garden-a', 'records'], unanswered);
  t.after(first.stop);
  await settle();
  assert.equal(unanswered.count, 1);
  assert.equal(first.result.isError, false, 'no message yet');
  t.mock.timers.tick(999);
  await settle();
  assert.equal(unanswered.count, 1);
  t.mock.timers.tick(1);
  await settle();
  assert.equal(unanswered.count, 2);
  assert.equal(first.result.isError, true);
  t.mock.timers.tick(30_000);
  await settle();
  assert.equal(unanswered.count, 2, 'one more try, not two');

  const refused = counted(() => Promise.reject({ code: '42501', message: 'denied' }));
  const second = screen(client, ['catalogue', 'plants'], refused);
  t.after(second.stop);
  await settle();
  assert.equal(second.result.isError, true, 'the message shows at once');
  t.mock.timers.tick(30_000);
  await settle();
  assert.equal(refused.count, 1);
});

test('a reload that fails keeps what was loaded on screen', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const client = await store({ retries: false });
  const read = counted((count) => (count === 1 ? 'first' : Promise.reject(lostConnection())));
  const shown = screen(client, ['garden', 'garden-a', 'records'], read);
  t.after(shown.stop);
  await settle();
  t.mock.timers.setTime(start + 2 * minute);
  await focus();
  assert.equal(read.count, 2);
  assert.equal(shown.result.data, 'first');
  assert.equal(shown.result.isRefetchError, true);
});

test('without a connection a read and a save are sent at once, and a failed save is never sent again', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start });
  const client = await store();
  onlineManager.setOnline(false);
  const read = counted(() => Promise.reject(lostConnection()));
  const shown = screen(client, ['garden', 'garden-a', 'records'], read);
  t.after(shown.stop);
  await settle();
  assert.equal(read.count, 1, 'the read does not wait for the connection');

  const save = counted(() => Promise.reject(lostConnection()));
  const saving = new MutationObserver(client, { mutationFn: save });
  const outcome = saving.mutate().catch((problem) => problem);
  await settle();
  assert.equal(save.count, 1, 'the save does not wait for the connection');
  assert.ok((await outcome) instanceof TypeError);
  onlineManager.setOnline(true);
  t.mock.timers.tick(30_000);
  await settle();
  assert.equal(save.count, 1);
});

test('each signed-in person gets a store of their own', async () => {
  const { createQueryClient, AccountQueries } = await load();
  const seen = [];
  const Probe = () => {
    seen.push(useQueryClient());
    return null;
  };
  const createClient = () => {
    const client = createQueryClient({ retries: false });
    made.push(client);
    return client;
  };
  const as = (id) => render(h(AccountQueries, { key: id, createClient }, h(Probe)));
  await as('ada');
  seen.at(-1).setQueryData(['garden', 'garden-a', 'records'], 'the records of Ada');
  await as('ada');
  assert.equal(seen.at(-1), seen[0], 'the same person keeps their store');
  await as('bo');
  assert.notEqual(seen.at(-1), seen[0]);
  assert.equal(seen.at(-1).getQueryData(['garden', 'garden-a', 'records']), undefined);
});

test('a screen a test mounts reads under the test’s own store', async () => {
  let seen;
  const Probe = () => {
    seen = useQueryClient();
    return null;
  };
  await render(h(Probe));
  assert.equal(seen, page.queries());
  assert.equal(seen.getDefaultOptions().queries.retry, false, 'a failed read shows at once in a test');
});

test(
  'a photo is kept as long as the person stays signed in, and never read again',
  { todo: 'red: a photo is downloaded again each time it is shown (Stage 9)' },
  async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start });
    const client = await store();
    const read = counted();
    screen(client, ['photo', 'garden-a/photo-1'], read).stop();
    await settle();
    t.mock.timers.tick(24 * 60 * minute);
    screen(client, ['photo', 'garden-a/photo-1'], read);
    await focus();
    assert.equal(read.count, 1);
  },
);
