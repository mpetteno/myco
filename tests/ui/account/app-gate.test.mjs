/*
 * The first screen: App.tsx shows the session check, the session error with
 * Retry, sign-in or the forced password change before the workspace opens.
 * The account service is a fake AuthPort whose answers each test controls.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { editorFixturePlugin } from '../../support/editor.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { shellRoot } from '../../support/shell.mjs';
import { gardensFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import {
  act,
  createElement as h,
  createRoot as createReactRoot,
  queries,
  root,
  setRoot,
} from '../../support/ui/dom.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';
import { emulatePhone } from '../../support/ui/workspace.mjs';

// The workspace behind the gate is built with the stand-ins the workspace tests use, canvas included.
const m = await loadModule('tests/ui/account/app-gate-modules.ts', 'app-gate', {
  plugins: [editorFixturePlugin()],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  supabaseClient: '(() => {throw new Error("The Supabase client must not be used");})()',
});

// The factory App is given, made as the app makes it.
const { createQueryClient } = await loadModule('src/app/queryClient.ts', 'query-client');

const createRoot = shellRoot({ createRoot: createReactRoot, createElement: h, AppProviders: m.AppProviders });
after(cleanupModules);

// An account service that answers the session check when a test says so, or fails it.
function service({ failAtOnce = false } = {}) {
  const observers = [];
  return {
    observers,
    observeSession(onSession, onError) {
      if (failAtOnce) throw new Error('Fixture: the account service is unreachable');
      observers.push({ onSession, onError });
      return () => {};
    },
    async signIn() {},
    async signUp() {
      return { needsConfirmation: false };
    },
    async signOut() {},
    async updateLanguage() {},
    async changePassword() {},
    async replacePassword() {},
  };
}

async function render(fake) {
  if (!root) setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(
      h(
        m.I18nProvider,
        { locale: 'en' },
        // The signed-in app reads under the test's store of loaded data.
        h(m.AuthServiceProvider, { service: fake }, h(m.App, { createClient: queries })),
      ),
    ),
  );
}

const status = () => document.querySelector('[role="status"]')?.textContent;
const alert = () => document.querySelector('[role="alert"]')?.textContent;
const retry = () => [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Try again');

test('while the session is checked, the app says so', async () => {
  await render(service());
  assert.equal(status(), 'Checking your session…');
});

test('a failed session check shows the error with Retry', async () => {
  const fake = service();
  await render(fake);
  await act(async () => fake.observers[0].onError());
  assert.equal(alert(), 'The account service is unavailable. Check your connection and try again.');
  assert.ok(retry());
});

test('Retry checks the session again', async () => {
  const fake = service();
  await render(fake);
  await act(async () => fake.observers[0].onError());
  await act(async () => retry().click());
  assert.equal(fake.observers.length, 2);
  assert.equal(status(), 'Checking your session…');
});

test('a Retry that fails at once keeps the error screen and its focus, with no "Checking" flash', async () => {
  await render(service({ failAtOnce: true }));
  const button = retry();
  button.focus();
  const shown = [];
  const observer = new window.MutationObserver(() => shown.push(document.body.textContent));
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  await act(async () => button.click());
  observer.disconnect();
  assert.equal(
    shown.some((text) => text.includes('Checking your session')),
    false,
  );
  assert.equal(retry(), button);
  assert.equal(document.activeElement, button);
});

test('without a session the sign-in form shows, with no way to make an account in a build that does not say so', async () => {
  const fake = service();
  await render(fake);
  await act(async () => fake.observers[0].onSession(null));
  assert.ok(document.getElementById('auth-email'));
  assert.doesNotMatch(document.body.textContent, /Create an account/);
  assert.equal(document.title, 'Sign in to your garden · Myco');
});

test('an account that must change its password sees only the password screen', async () => {
  const fake = service();
  await render(fake);
  const user = { id: 'gardener', email: 'gardener@example.test', language: 'en', mustChangePassword: true };
  await act(async () => fake.observers[0].onSession({ user }));
  assert.ok(document.getElementById('auth-new-password'));
  assert.equal(document.getElementById('auth-email'), null);
});

test('on a phone, the pages before the workspace offer Help alone in their menu', async (t) => {
  t.after(emulatePhone());
  const menuEntries = async () => {
    await act(async () => document.querySelector('button[aria-label="Menu"]').click());
    const dialog = document.querySelector('dialog[open]');
    const entries = [...dialog.querySelectorAll('nav button')].map((item) => item.textContent.trim());
    await act(async () => dialog.querySelector('button[aria-label="Close"]').click());
    return entries;
  };
  const fake = service();
  await render(fake);
  assert.equal(status(), 'Checking your session…');
  assert.deepEqual(await menuEntries(), ['Help']);
  await act(async () => fake.observers[0].onError());
  assert.ok(retry(), 'the session failure');
  assert.deepEqual(await menuEntries(), ['Help']);
  await act(async () => fake.observers[0].onSession(null));
  assert.ok(document.getElementById('auth-email'), 'the sign-in page');
  assert.deepEqual(await menuEntries(), ['Help']);
  const user = { id: 'gardener', email: 'gardener@example.test', language: 'en', mustChangePassword: true };
  await act(async () => fake.observers[0].onSession({ user }));
  assert.ok(document.getElementById('auth-new-password'), 'the password page');
  assert.deepEqual(await menuEntries(), ['Help']);
});

test('a signed-in session gives the menu its Account entry, with no user handed down', async () => {
  const fake = service();
  if (!root) setRoot(createRoot(document.getElementById('root')));
  const menu = h(m.AuthServiceProvider, { service: fake }, inWorkspace(m, h(m.WorkspaceMenu)));
  await act(async () => root.render(h(m.I18nProvider, { locale: 'en' }, menu)));
  const user = { id: 'gardener', email: 'gardener@example.test', language: 'en', mustChangePassword: false };
  const entries = async () => {
    await act(async () => document.querySelector('button[aria-haspopup="dialog"]').click());
    const dialog = document.querySelector('dialog[open]');
    const shown = [...dialog.querySelectorAll('nav button')].map((item) => item.textContent.trim());
    await act(async () => dialog.querySelector('button[aria-label="Close"]').click());
    return shown;
  };
  await act(async () => fake.observers[0].onSession({ user: { ...user, mustChangePassword: true } }));
  assert.equal((await entries()).includes('Account'), false, 'no Account before the password is changed');
  await act(async () => fake.observers[0].onSession({ user }));
  assert.deepEqual(await entries(), ['Gardens', 'Catalogue', 'Help', 'Keyboard shortcuts', 'Account']);
});

const gardener = { id: 'gardener', email: 'gardener@example.test', language: 'en', mustChangePassword: false };

// Signs in to an account without gardens, and waits for its empty start.
async function signIn(fake) {
  globalThis.__fixture = gardensFixture({ gardens: [] });
  await act(async () => fake.observers[0].onSession({ user: gardener }));
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
}

test('a link opened while signed out is still in the address after signing in', async () => {
  window.history.replaceState(null, '', '/g/garden-a/drafts/draft-a');
  const fake = service();
  await render(fake);
  await act(async () => fake.observers[0].onSession(null));
  assert.ok(document.getElementById('auth-email'));
  assert.equal(window.location.pathname, '/g/garden-a/drafts/draft-a');
  await signIn(fake);
  assert.equal(window.location.pathname, '/g/garden-a/drafts/draft-a');
});

test('signing out puts the address back to the start, for the next person to sign in on this tab', async () => {
  window.history.replaceState(null, '', '/g/garden-a');
  const fake = service();
  await render(fake);
  await signIn(fake);
  assert.equal(window.location.pathname, '/g/garden-a');
  await act(async () => fake.observers[0].onSession(null));
  assert.ok(document.getElementById('auth-email'));
  assert.equal(window.location.pathname, '/');
});

test('signing out forgets the garden the tab had open', async () => {
  const note = 'myco:workspace:gardener:garden';
  const fake = service();
  await render(fake);
  await signIn(fake);
  window.sessionStorage.setItem(note, 'garden-a');
  await act(async () => fake.observers[0].onSession(null));
  assert.ok(document.getElementById('auth-email'));
  assert.equal(window.sessionStorage.getItem(note), null);
});

test('each person signed in on the tab reads into a store of their own', async () => {
  const fake = service();
  // The stores App asks for, one for each person: what one loaded, the next does not see.
  const stores = [];
  const createClient = () => {
    stores.push(createQueryClient({ retries: false }));
    return stores.at(-1);
  };
  if (!root) setRoot(createRoot(document.getElementById('root')));
  const app = h(m.AuthServiceProvider, { service: fake }, h(m.App, { createClient }));
  await act(async () => root.render(h(m.I18nProvider, { locale: 'en' }, app)));
  await signIn(fake);
  const first = stores.at(-1);
  first.setQueryData(['catalogue', 'administrator'], true);
  const other = { ...gardener, id: 'other', email: 'other@example.test' };
  await act(async () => fake.observers[0].onSession({ user: other }));
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.notEqual(stores.at(-1), first, 'the next person gets a store of their own');
  assert.equal(stores.at(-1).getQueryData(['catalogue', 'administrator']), undefined);
  for (const store of stores) store.clear();
});

test('the pages before the workspace draw as src/main.tsx mounts the app, with no store above it', async () => {
  const { createRoot: createPlainRoot } = await import('react-dom/client');
  const container = document.body.appendChild(document.createElement('div'));
  const alone = shellRoot({ createRoot: createPlainRoot, createElement: h, AppProviders: m.AppProviders })(container);
  const fake = service();
  const app = h(
    m.I18nProvider,
    { locale: 'en' },
    h(m.AuthServiceProvider, { service: fake }, h(m.App, { createClient: queries })),
  );
  try {
    await act(async () => alone.render(app));
    assert.match(container.textContent, /Checking your session/);
    await act(async () => fake.observers[0].onError());
    assert.match(container.textContent, /The account service is unavailable/);
    await act(async () => fake.observers[0].onSession(null));
    assert.ok(container.querySelector('#auth-email'), 'the sign-in form');
  } finally {
    await act(async () => alone.unmount());
    container.remove();
  }
});

test('on a phone, sign-in shows no Back, as there is nowhere to go back to', async (t) => {
  t.after(emulatePhone());
  const fake = service();
  await render(fake);
  await act(async () => fake.observers[0].onSession(null));
  assert.ok(document.getElementById('auth-email'));
  assert.equal(document.querySelector('header button[aria-label="Back"]'), null);
});

test('on a computer, sign-in offers Help in its menu', async () => {
  const fake = service();
  await render(fake);
  await act(async () => fake.observers[0].onSession(null));
  const menu = document.querySelector('header button[aria-haspopup="dialog"]');
  assert.ok(menu, 'the menu');
  await act(async () => menu.click());
  assert.deepEqual(
    [...document.querySelectorAll('dialog[open] nav button')].map((item) => item.textContent.trim()),
    ['Help'],
  );
});
