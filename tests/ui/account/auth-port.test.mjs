/*
 * The app reaches auth only through AuthPort, so any implementation can stand in
 * for Supabase. These tests drive the real screens with a fake one.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { shellRoot } from '../../support/shell.mjs';
import { act, createElement as h, createRoot as createReactRoot, dom, root, setRoot } from '../../support/ui/dom.mjs';
import { emulatePhone } from '../../support/ui/workspace.mjs';

// The sign-up confirmation link leads back to the start of the app on this host.
dom.reconfigure({ url: 'http://localhost:5173/' });

const m = await loadModule('tests/ui/account/auth-port-modules.ts', 'auth-port', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  supabaseClient: '(() => {throw new Error("The Supabase client must not be used");})()',
});

const createRoot = shellRoot({ createRoot: createReactRoot, createElement: h, WorkspaceShell: m.WorkspaceShell });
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

function Probe() {
  const session = m.useSession();
  if (session === 'loading') return h('p', null, 'loading');
  if (session === 'signed-out' || session === 'failed') return h(m.AuthScreen);
  if (session.user.mustChangePassword) return h(m.PasswordChangeScreen, { email: session.user.email });
  return h('div', null, h('p', { id: 'who' }, session.user.email), h(m.AccountPanel));
}

async function render(fake) {
  if (!root) setRoot(createRoot(document.getElementById('root')));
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

test('on a phone, the sign-in and password pages offer Help alone in their menu', async (t) => {
  t.after(emulatePhone());
  const fake = fakeAuth({ mustChangePassword: true });
  await render(fake);
  const menuEntries = async () => {
    await act(async () => document.querySelector('button[aria-label="More"]').click());
    const dialog = document.querySelector('dialog[open]');
    const entries = [...dialog.querySelectorAll('nav button')].map((item) => item.textContent.trim());
    await act(async () => dialog.querySelector('button[aria-label="Close"]').click());
    return entries;
  };
  assert.deepEqual(await menuEntries(), ['Help']);
  await type('auth-email', account.email);
  await type('auth-password', 'garden-password');
  await submit();
  assert.ok(document.getElementById('auth-new-password'), 'the password page');
  assert.deepEqual(await menuEntries(), ['Help']);
});
