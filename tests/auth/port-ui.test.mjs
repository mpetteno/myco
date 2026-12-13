// The app reaches auth only through AuthPort, so any implementation can stand in
// for Supabase. These tests drive the real screens with a fake one.

import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { after, afterEach, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { JSDOM } from 'jsdom';
import { build } from 'vite';
const dom = new JSDOM('<html lang="en"><div id="root"></div></html>', { url: 'http://localhost:5173/' });
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'HTMLInputElement', 'Event'])
  globalThis[key] = dom.window[key];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement: h } = await import('react');
const { createRoot } = await import('react-dom/client');
mkdirSync('node_modules/.tmp', { recursive: true });
const directory = mkdtempSync(resolve('node_modules/.tmp/myco-auth-port-'));
const client = join(directory, 'client.mjs');
writeFileSync(client, 'export const getSupabaseClient=()=>{throw new Error("The Supabase client must not be used");};');
const result = await build({
  configFile: false,
  envFile: false,
  logLevel: 'silent',
  plugins: [
    {
      name: 'auth-port-fixture',
      enforce: 'pre',
      resolveId(source) {
        if (source.endsWith('/supabase/client')) return client;
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    lib: { entry: 'tests/auth/port-ui-modules.ts', formats: ['es'] },
    rolldownOptions: { external: ['react', 'react-dom', 'react/jsx-runtime'] },
  },
});
const file = join(directory, 'auth-port.mjs');
writeFileSync(file, (Array.isArray(result) ? result[0] : result).output.find((item) => item.type === 'chunk').code);
const m = await import(pathToFileURL(file).href);
let root;
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
});
after(() => {
  dom.window.close();
  rmSync(directory, { recursive: true, force: true });
});

const account = { id: 'gardener', email: 'gardener@example.test', language: 'en', mustChangePassword: false };
function fakeAuth({ confirmation = false, mustChangePassword = false, changeError } = {}) {
  let current = { ...account, mustChangePassword };
  const calls = [],
    listeners = new Set();
  const emit = (session) => listeners.forEach((listener) => listener(session));
  return {
    calls,
    emit,
    service: {
      async signIn(email, password) {
        calls.push(['signIn', email, password]);
        emit({ user: current });
      },
      async signUp(email, password, redirectTo) {
        calls.push(['signUp', email, password, redirectTo]);
        if (!confirmation) emit({ user: account });
        return { needsConfirmation: confirmation };
      },
      async signOut() {
        calls.push(['signOut']);
        emit(null);
      },
      observeSession(onSession) {
        listeners.add(onSession);
        queueMicrotask(() => onSession(null));
        return () => listeners.delete(onSession);
      },
      async updateLanguage(userId, language) {
        calls.push(['updateLanguage', userId, language]);
        return { ...current, language };
      },
      async changePassword(password) {
        calls.push(['changePassword', password]);
        if (changeError) throw changeError;
        current = { ...current, mustChangePassword: false };
        emit({ user: current });
        return current;
      },
    },
  };
}
function Probe() {
  const auth = m.useAuthSession();
  if (auth.loading) return h('p', null, 'loading');
  if (auth.session?.user.mustChangePassword) return h(m.PasswordChangeScreen, { email: auth.session.user.email });
  return auth.session
    ? h('div', null, h('p', { id: 'who' }, auth.session.user.email), h(m.AccountPanel, { user: auth.session.user }))
    : h(m.AuthScreen);
}
async function render(fake) {
  root ??= createRoot(document.getElementById('root'));
  await act(async () =>
    root.render(h(m.I18nProvider, { locale: 'en' }, h(m.AuthServiceProvider, { service: fake.service }, h(Probe)))),
  );
}
const button = (label) => [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === label);
async function click(label) {
  assert.ok(button(label), label);
  await act(async () => button(label).click());
}
async function type(id, value) {
  await act(async () => {
    const input = document.getElementById(id);
    assert.ok(input, id);
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function submit() {
  await act(async () =>
    document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
}

test('sign-in, the session and sign-out all go through the injected AuthPort', async () => {
  const fake = fakeAuth();
  await render(fake);
  assert.ok(document.getElementById('auth-email'), 'signed out shows the sign-in form');
  await type('auth-email', '  gardener@example.test ');
  await type('auth-password', 'Fixture-password!');
  await submit();
  assert.deepEqual(fake.calls, [['signIn', 'gardener@example.test', 'Fixture-password!']]);
  assert.equal(document.getElementById('who').textContent, 'gardener@example.test');
  await click('Sign out');
  assert.deepEqual(fake.calls.at(-1), ['signOut']);
  assert.ok(document.getElementById('auth-email'), 'signing out returns to the form');
});

test('sign-up passes the app address for the confirmation link', async () => {
  const fake = fakeAuth({ confirmation: true });
  await render(fake);
  await click('Create an account');
  await type('auth-email', 'gardener@example.test');
  await type('auth-password', 'Fixture-password!');
  await type('auth-confirmation', 'Fixture-password!');
  await submit();
  assert.deepEqual(fake.calls, [['signUp', 'gardener@example.test', 'Fixture-password!', 'http://localhost:5173/']]);
  assert.match(document.body.textContent, /Check your email for a confirmation link/);
});

test('an account with a default password must choose a new one before the app opens', async () => {
  const fake = fakeAuth({ mustChangePassword: true });
  await render(fake);
  await type('auth-email', 'gardener@example.test');
  await type('auth-password', 'myco-local-admin');
  await submit();
  assert.match(document.body.textContent, /Choose a new password/);
  assert.equal(document.getElementById('who'), null, 'the workspace stays closed');
  await type('auth-new-password', 'A-new-password!');
  await type('auth-confirmation', 'Something else!');
  await submit();
  assert.equal(document.getElementById('auth-error').textContent, 'The passwords do not match.');
  assert.equal(
    fake.calls.some(([name]) => name === 'changePassword'),
    false,
  );
  await type('auth-confirmation', 'A-new-password!');
  await submit();
  assert.deepEqual(fake.calls.at(-1), ['changePassword', 'A-new-password!']);
  assert.equal(document.getElementById('who').textContent, 'gardener@example.test', 'the app opens after the change');
});

test('a refused new password keeps the account on the password screen', async () => {
  const fake = fakeAuth({ mustChangePassword: true, changeError: { code: 'same_password' } });
  await render(fake);
  await type('auth-email', 'gardener@example.test');
  await type('auth-password', 'myco-local-admin');
  await submit();
  await type('auth-new-password', 'myco-local-admin');
  await type('auth-confirmation', 'myco-local-admin');
  await submit();
  assert.equal(document.getElementById('auth-error').textContent, 'Choose a password different from the current one.');
  assert.equal(document.getElementById('who'), null);
  await click('Sign out');
  assert.ok(document.getElementById('auth-email'), 'signing out from the password screen works');
});
