/*
 * The app reaches auth only through AuthPort, so any implementation can stand in
 * for Supabase. These tests drive the real screens with a fake one.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { useState } from 'react';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { shellRoot } from '../../support/shell.mjs';
import { act, createElement as h, createRoot as createReactRoot, dom, root, setRoot } from '../../support/ui/dom.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

// The sign-up confirmation link leads back to the start of the app on this host.
dom.reconfigure({ url: 'http://localhost:5173/' });

const m = await loadModule('tests/ui/account/auth-port-modules.ts', 'auth-port', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  supabaseClient: '(() => {throw new Error("The Supabase client must not be used");})()',
});

const createRoot = shellRoot({ createRoot: createReactRoot, createElement: h, AppProviders: m.AppProviders });
after(cleanupModules);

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
        // As the real port: the service's refusal is the app's error, in the account's words.
        if (changeError) throw m.toDataError(changeError, m.authTexts);
        current = { ...current, mustChangePassword: false };
        emit({ user: current });
        return current;
      },
    },
  };
}

// The screens as App.tsx draws them: the pages before the workspace in a navigation that goes
// nowhere, the account panel in the workspace's.
function Probe() {
  const session = m.useSession();
  const beforeWorkspace = (page) => h(m.WorkspaceNavigationProvider, { destination: null }, page);
  if (session === 'loading') return h('p', null, 'loading');
  if (session === 'signed-out' || session === 'failed') return beforeWorkspace(h(m.AuthScreen));
  if (session.user.mustChangePassword) return beforeWorkspace(h(m.PasswordChangeScreen, { email: session.user.email }));
  return inWorkspace(m, h('div', null, h('p', { id: 'who' }, session.user.email), h(m.AccountPanel)));
}

// The account panel of a signed-in person, with `page` beside it.
async function renderSignedIn(fake, page) {
  if (!root) setRoot(createRoot(document.getElementById('root')));
  const Workspace = () =>
    typeof m.useSession() === 'object' ? inWorkspace(m, h('div', null, page, h(m.AccountPanel))) : null;
  await act(async () =>
    root.render(h(m.I18nProvider, { locale: 'en' }, h(m.AuthServiceProvider, { service: fake.service }, h(Workspace)))),
  );
  await act(async () => fake.emit({ user: account }));
}

async function render(fake, locale = 'en') {
  if (!root) setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(h(m.I18nProvider, { locale }, h(m.AuthServiceProvider, { service: fake.service }, h(Probe)))),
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
  await act(async () => document.querySelector('form').requestSubmit());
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

test('the sign-up notice shown before a language switch shows in the new language', async () => {
  const fake = fakeAuth({ confirmation: true });
  await render(fake);
  await click('Create an account');
  await type('auth-email', 'gardener@example.test');
  await type('auth-password', 'Fixture-password!');
  await type('auth-confirmation', 'Fixture-password!');
  await submit();
  assert.match(document.body.textContent, /Check your email for a confirmation link/);
  await render(fake, 'it');
  assert.match(document.body.textContent, /Cerca nella posta il link di conferma/);
});

test('sign-up from the address of a draft still passes the app start, the one address the sign-in service allows', async (t) => {
  window.history.replaceState(null, '', '/g/garden-a/drafts/draft-a');
  t.after(() => window.history.replaceState(null, '', '/'));
  const fake = fakeAuth({ confirmation: true });
  await render(fake);
  await click('Create an account');
  await type('auth-email', 'gardener@example.test');
  await type('auth-password', 'Fixture-password!');
  await type('auth-confirmation', 'Fixture-password!');
  await submit();
  assert.equal(fake.calls.at(-1)[3], 'http://localhost:5173/');
  assert.equal(window.location.pathname, '/g/garden-a/drafts/draft-a', 'the address is still there after signing in');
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

// A form with changes on the page under Account, as Rename garden on a computer.
function DirtyForm({ log }) {
  const [dirty, setDirty] = useState(true);
  const form = m.useFormLeave({
    dirty,
    submit: async () => {
      log.push('saved');
      setDirty(false);
      return true;
    },
    discard: () => {
      log.push('discarded');
      setDirty(false);
    },
  });
  return h('form', { ref: form });
}

for (const [answer, done] of [
  ['Save and leave', 'saved'],
  ['Discard and leave', 'discarded'],
])
  test(`signing out over an unsaved form asks, and ${answer} then signs out`, { todo: 'red: a dead end' }, async () => {
    const fake = fakeAuth();
    const log = [];
    await renderSignedIn(fake, h(DirtyForm, { log }));
    await click('Sign out');
    assert.equal(document.querySelector('dialog[open] h2')?.textContent, 'Unsaved changes');
    assert.deepEqual(fake.calls, [], 'nothing yet');
    await click(answer);
    assert.deepEqual(log, [done]);
    assert.deepEqual(fake.calls, [['signOut']]);
  });

test('staying on an unsaved form keeps the person signed in', { todo: 'red: a dead end' }, async () => {
  const fake = fakeAuth();
  const log = [];
  await renderSignedIn(fake, h(DirtyForm, { log }));
  await click('Sign out');
  await click('Stay');
  assert.deepEqual(log, []);
  assert.deepEqual(fake.calls, []);
  assert.ok(button('Sign out'));
});
