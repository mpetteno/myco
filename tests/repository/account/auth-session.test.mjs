import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { supabaseAuth, toAppUser } = await loadModule('src/features/account/api/authRepository.ts', 'session');
const observeAuthSession = supabaseAuth.observeSession;
after(cleanupModules);

function pendingClient() {
  let resolve,
    reject,
    listener,
    unsubscribed = 0;
  const promise = new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  globalThis.__mycoAuthClient = {
    auth: {
      onAuthStateChange: (callback) => {
        listener = callback;
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                unsubscribed++;
              },
            },
          },
        };
      },
      getSession: () => promise,
    },
  };
  return { resolve, reject, emit: (session) => listener('SIGNED_IN', session), count: () => unsubscribed };
}

test('a late restore cannot overwrite a newer sign-in', async () => {
  const client = pendingClient(),
    sessions = [],
    errors = [];
  const stop = observeAuthSession(
    (session) => sessions.push(session),
    () => errors.push(true),
  );
  const signedIn = { user: { id: 'new-account', email: 'new@example.test', user_metadata: { ui_language: 'it' } } };
  client.emit(signedIn);
  client.resolve({ data: { session: null }, error: null });
  await tick();
  const mapped = { user: { id: 'new-account', email: 'new@example.test', language: 'it', mustChangePassword: false } };
  assert.deepEqual(sessions, [mapped]);
  assert.deepEqual(errors, []);
  stop();
  assert.equal(client.count(), 1);
  client.emit(null);
  assert.deepEqual(sessions, [mapped]);
});

test('restore failures reach the retry screen and disposed observers ignore them', async () => {
  let client = pendingClient(),
    failures = 0;
  let stop = observeAuthSession(
    () => assert.fail(),
    () => {
      failures++;
    },
  );
  client.reject(new Error('Fixture network failure'));
  await tick();
  assert.equal(failures, 1);
  stop();
  client = pendingClient();
  stop = observeAuthSession(
    () => assert.fail(),
    () => {
      failures++;
    },
  );
  stop();
  client.reject(new Error('Late response'));
  await tick();
  assert.equal(failures, 1);
});

test('accounts map to Myco users without provider fields', () => {
  assert.deepEqual(
    toAppUser({
      id: 'a',
      email: 'a@example.test',
      user_metadata: { ui_language: 'fr', other: 1 },
      aud: 'authenticated',
    }),
    { id: 'a', email: 'a@example.test', language: 'system', mustChangePassword: false },
  );
  assert.deepEqual(toAppUser({ id: 'b', user_metadata: { must_change_password: true } }), {
    id: 'b',
    email: null,
    language: 'system',
    mustChangePassword: true,
  });
});
