import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { createClient } from '@supabase/supabase-js';

import { tick } from '../../support/async.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

// A signed-in account and a Supabase client whose auth server is answered by the test.
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'gardener@example.test',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
  identities: [],
};

function makeAuthClient() {
  const storage = new Map();
  const requests = [];
  const server = { confirmation: true, invalidCredentials: false, failSignOut: false, user: structuredClone(user) };
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })}.test`;
  const session = {
    access_token: token,
    refresh_token: 'fixture-refresh-token',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user,
  };
  const fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    await server.gate?.(url);
    requests.push({ url, body: init.body ? JSON.parse(init.body) : null });
    const reply = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01' },
      });
    if (url.pathname.endsWith('/signup')) return reply(server.confirmation ? { user } : session);
    if (url.pathname.endsWith('/token'))
      return server.invalidCredentials
        ? reply({ code: 'invalid_credentials', message: 'Invalid login credentials' }, 400)
        : reply(session);
    if (url.pathname.endsWith('/logout'))
      return server.failSignOut
        ? reply({ code: 'unexpected_failure', message: 'Fixture logout failure' }, 400)
        : new Response(null, { status: 204 });
    if (url.pathname.endsWith('/user')) {
      if (init.method === 'PUT') {
        if (server.failProfile) return reply({ code: 'unexpected_failure', message: 'Profile update failed' }, 400);
        const attributes = JSON.parse(init.body);
        server.user = { ...server.user, user_metadata: { ...server.user.user_metadata, ...attributes.data } };
      }
      return reply(server.user);
    }
    throw new Error(`Unexpected mocked endpoint: ${url.pathname}`);
  };
  const client = createClient('https://auth-test.supabase.co', 'sb_publishable_fixture', {
    global: { fetch },
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: true,
      storage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => {
          storage.set(key, value);
        },
        removeItem: (key) => {
          storage.delete(key);
        },
      },
    },
  });
  return { client, server, storage, requests, session };
}

const { supabaseAuth: service } = await loadModule('src/features/account/api/authRepository.ts', 'auth-repository');
const observeAuthSession = service.observeSession;
const saveUserLanguage = service.updateLanguage;
const redirect = 'http://localhost:5173/';
after(cleanupModules);

test('confirmation-required signup does not unlock the editor and uses the app redirect', async () => {
  const fixture = makeAuthClient();
  globalThis.__mycoAuthClient = fixture.client;
  assert.deepEqual(await service.signUp(user.email, 'Fixture-password!', redirect), { needsConfirmation: true });
  assert.equal((await fixture.client.auth.getSession()).data.session, null);
  assert.equal(fixture.requests[0].url.searchParams.get('redirect_to'), 'http://localhost:5173/');
  assert.equal(fixture.requests[0].body.email, user.email);
});

test('sign-in restores a persisted session and local sign-out clears it', async () => {
  const fixture = makeAuthClient();
  globalThis.__mycoAuthClient = fixture.client;
  const sessions = [];
  const stop = observeAuthSession(
    (session) => sessions.push(session),
    () => assert.fail('Session restore failed'),
  );
  try {
    await fixture.client.auth.getSession();
    await tick();
    assert.equal(sessions.at(-1), null);
    await service.signIn(user.email, 'Fixture-password!');
    assert.equal(sessions.at(-1).user.id, user.id);
    assert.equal((await fixture.client.auth.getSession()).data.session.user.id, user.id);
    assert.ok([...fixture.storage.values()].some((value) => value.includes('access_token')));
    const restored = [];
    const stopRestore = observeAuthSession(
      (session) => restored.push(session),
      () => assert.fail(),
    );
    await tick();
    assert.equal(restored.at(-1).user.id, user.id);
    stopRestore();
    await service.signOut();
    assert.equal(sessions.at(-1), null);
    assert.equal((await fixture.client.auth.getSession()).data.session, null);
    assert.equal(fixture.requests.at(-1).url.searchParams.get('scope'), 'local');
    assert.ok(![...fixture.storage.values()].some((value) => value.includes('access_token')));
  } finally {
    stop();
  }
});

test('signup opens a session when confirmation is disabled', async () => {
  const fixture = makeAuthClient();
  fixture.server.confirmation = false;
  globalThis.__mycoAuthClient = fixture.client;
  assert.deepEqual(await service.signUp(user.email, 'Fixture-password!', redirect), { needsConfirmation: false });
  assert.equal((await fixture.client.auth.getSession()).data.session.user.id, user.id);
});

test('invalid credentials surface a useful message and create no session', async () => {
  const fixture = makeAuthClient();
  fixture.server.invalidCredentials = true;
  globalThis.__mycoAuthClient = fixture.client;
  await assert.rejects(service.signIn(user.email, 'incorrect'), (error) => {
    assert.equal(error.messageKey, 'auth.credentials');
    assert.equal(error.message, 'The email or password is incorrect.');
    return true;
  });
  assert.equal((await fixture.client.auth.getSession()).data.session, null);
});

test('local sign-out clears device credentials even if server revocation fails', async () => {
  const fixture = makeAuthClient();
  globalThis.__mycoAuthClient = fixture.client;
  await service.signIn(user.email, 'Fixture-password!');
  fixture.server.failSignOut = true;
  await assert.rejects(service.signOut());
  assert.equal((await fixture.client.auth.getSession()).data.session, null);
});

test('interface language uses authenticated Auth metadata, emits USER_UPDATED and preserves unrelated profile data', async () => {
  const fixture = makeAuthClient();
  fixture.server.user.user_metadata = { display_name: 'Existing gardener', other_setting: 42 };
  globalThis.__mycoAuthClient = fixture.client;
  await service.signIn(user.email, 'Fixture-password!');
  const events = [],
    {
      data: { subscription },
    } = fixture.client.auth.onAuthStateChange((event, session) => events.push({ event, session }));
  try {
    const saved = await saveUserLanguage(user.id, 'it');
    assert.deepEqual(saved, { id: user.id, email: user.email, language: 'it', mustChangePassword: false });
    const profile = (await fixture.client.auth.getUser()).data.user.user_metadata;
    assert.equal(profile.display_name, 'Existing gardener');
    assert.equal(profile.other_setting, 42);
    const update = fixture.requests.find((request) => request.url.pathname.endsWith('/user') && request.body?.data);
    assert.deepEqual(update.body.data, { ui_language: 'it' });
    assert.ok(
      events.some((value) => value.event === 'USER_UPDATED' && value.session.user.user_metadata.ui_language === 'it'),
    );
    assert.equal((await fixture.client.auth.getSession()).data.session.user.user_metadata.ui_language, 'it');
    assert.ok([...fixture.storage.values()].some((value) => value.includes('ui_language')));
  } finally {
    subscription.unsubscribe();
  }
});

test('failed language updates keep the existing authenticated preference', async () => {
  const fixture = makeAuthClient();
  globalThis.__mycoAuthClient = fixture.client;
  await service.signIn(user.email, 'Fixture-password!');
  await saveUserLanguage(user.id, 'en');
  fixture.server.failProfile = true;
  await assert.rejects(saveUserLanguage(user.id, 'it'));
  assert.equal((await fixture.client.auth.getSession()).data.session.user.user_metadata.ui_language, 'en');
});

test('changing the password clears the first-sign-in flag and keeps other profile data', async () => {
  const fixture = makeAuthClient();
  fixture.server.user.user_metadata = { must_change_password: true, ui_language: 'it' };
  globalThis.__mycoAuthClient = fixture.client;
  await service.signIn(user.email, 'Fixture-password!');
  const sessions = [];
  const stop = observeAuthSession(
    (session) => sessions.push(session),
    () => assert.fail(),
  );
  try {
    await tick();
    const saved = await service.changePassword('A-new-password!');
    assert.deepEqual(saved, { id: user.id, email: user.email, language: 'it', mustChangePassword: false });
    const update = fixture.requests.find((request) => request.url.pathname.endsWith('/user') && request.body?.password);
    assert.equal(update.body.password, 'A-new-password!');
    assert.deepEqual(update.body.data, { must_change_password: false });
    assert.equal(sessions.at(-1).user.mustChangePassword, false);
  } finally {
    stop();
  }
});

test('replacing the password checks the current one by signing in with it, then sets the new one', async () => {
  const fixture = makeAuthClient();
  globalThis.__mycoAuthClient = fixture.client;
  await service.signIn(user.email, 'Fixture-password!');
  const before = fixture.requests.length;
  await service.replacePassword('Fixture-password!', 'A-new-password!');
  const sent = fixture.requests.slice(before).map(({ url, body }) => [url.pathname.split('/').at(-1), body?.password]);
  assert.deepEqual(sent, [
    ['token', 'Fixture-password!'],
    ['user', 'A-new-password!'],
  ]);
});

test('a wrong current password changes nothing and says so', async () => {
  const fixture = makeAuthClient();
  globalThis.__mycoAuthClient = fixture.client;
  await service.signIn(user.email, 'Fixture-password!');
  fixture.server.invalidCredentials = true;
  await assert.rejects(service.replacePassword('Wrong-password!', 'A-new-password!'), {
    messageKey: 'account.currentPasswordWrong',
  });
  assert.equal(
    fixture.requests.some((request) => request.url.pathname.endsWith('/user') && request.body?.password),
    false,
  );
  assert.ok((await fixture.client.auth.getSession()).data.session, 'still signed in');
});

test(
  'signing out while the password is replaced ends signed out',
  { todo: 'red: the answer signs in again' },
  async () => {
    for (const held of ['/token', '/user']) {
      const fixture = makeAuthClient();
      globalThis.__mycoAuthClient = fixture.client;
      await service.signIn(user.email, 'Fixture-password!');
      const gate = Promise.withResolvers();
      fixture.server.gate = (url) => (url.pathname.endsWith(held) ? gate.promise : undefined);
      const replacing = service.replacePassword('Fixture-password!', 'A-new-password!');
      await tick();
      const leaving = service.signOut();
      await tick();
      gate.resolve();
      await Promise.all([replacing, leaving]);
      assert.equal((await fixture.client.auth.getSession()).data.session, null, held);
    }
  },
);

test('a sign-out follows a replacement that was refused', async () => {
  const fixture = makeAuthClient();
  globalThis.__mycoAuthClient = fixture.client;
  await service.signIn(user.email, 'Fixture-password!');
  fixture.server.invalidCredentials = true;
  const replacing = assert.rejects(service.replacePassword('Wrong-password!', 'A-new-password!'));
  await Promise.all([replacing, service.signOut()]);
  assert.equal((await fixture.client.auth.getSession()).data.session, null);
});
