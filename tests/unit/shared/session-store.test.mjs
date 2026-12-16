/*
 * The one session of the app (src/shared/account/sessionStore.ts): it observes the
 * account service while somebody reads it, and holds what the service last reported.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const todo = 'red: one session for the whole app (Stage 5)';
const load = () => loadModule('src/shared/account/sessionStore.ts', 'session-store');
after(cleanupModules);

const gardener = { id: 'gardener', email: 'gardener@example.test', language: 'en', mustChangePassword: false };

// An account service that reports what a test tells it to, and counts who observes it.
function service({ failAtOnce = false } = {}) {
  const fake = {
    started: 0,
    stopped: 0,
    observe(onSession, onError) {
      if (failAtOnce) throw new Error('Fixture: the account service is unreachable');
      fake.started++;
      Object.assign(fake, { onSession, onError });
      return () => fake.stopped++;
    },
  };
  return fake;
}

// Reads the store as a screen does, and notes every value it is told about.
function reader(store) {
  const seen = [];
  const leave = store.subscribe(() => seen.push(store.getSnapshot()));
  return { seen, leave };
}

test('the session is loading until the account service reports the user', { todo }, async () => {
  const { createSessionStore } = await load();
  const fake = service();
  const store = createSessionStore(fake.observe);
  assert.equal(store.getSnapshot(), 'loading');
  assert.equal(fake.started, 0, 'nobody reads the session yet');

  const { seen } = reader(store);
  assert.equal(store.getSnapshot(), 'loading');
  fake.onSession({ user: gardener });
  assert.deepEqual(store.getSnapshot(), { user: gardener });
  fake.onSession(null);
  fake.onError();
  assert.deepEqual(seen, [{ user: gardener }, 'signed-out', 'failed']);
});

test('a check that fails at once is failed, with no loading step', { todo }, async () => {
  const { createSessionStore } = await load();
  const store = createSessionStore(service({ failAtOnce: true }).observe);
  const { seen } = reader(store);
  assert.equal(store.getSnapshot(), 'failed');
  store.retry();
  assert.equal(store.getSnapshot(), 'failed');
  assert.deepEqual(seen, [], 'a reader is told of nothing: the value it reads after subscribing is already failed');
});

test('retry observes again, and the session is loading until the answer', { todo }, async () => {
  const { createSessionStore } = await load();
  const fake = service();
  const store = createSessionStore(fake.observe);
  const { seen } = reader(store);
  const first = fake.onSession;
  fake.onError();
  store.retry();
  assert.deepEqual([fake.started, fake.stopped], [2, 1]);
  assert.deepEqual(seen, ['failed', 'loading']);
  first({ user: gardener });
  assert.equal(store.getSnapshot(), 'loading', 'an answer to the check that was stopped is ignored');
});

test('the same user reported again keeps the same value', { todo }, async () => {
  const { createSessionStore } = await load();
  const fake = service();
  const store = createSessionStore(fake.observe);
  const { seen } = reader(store);
  fake.onSession({ user: gardener });
  const held = store.getSnapshot();
  fake.onSession({ user: { ...gardener } });
  assert.equal(store.getSnapshot(), held);
  assert.equal(seen.length, 1);

  fake.onSession({ user: { ...gardener, language: 'it' } });
  assert.notEqual(store.getSnapshot(), held);
  assert.equal(store.getSnapshot().user.language, 'it');
  assert.equal(seen.length, 2);
});

test('observing stops when the last reader leaves', { todo }, async () => {
  const { createSessionStore } = await load();
  const fake = service();
  const store = createSessionStore(fake.observe);
  const first = reader(store),
    second = reader(store);
  assert.equal(fake.started, 1, 'two readers share one observation');
  first.leave();
  assert.equal(fake.stopped, 0);
  second.leave();
  assert.equal(fake.stopped, 1);
});
