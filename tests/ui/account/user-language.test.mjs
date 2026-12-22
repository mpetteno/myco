import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { signedIn } from '../../support/session.mjs';
import { shellRoot } from '../../support/shell.mjs';
import {
  act,
  createElement as h,
  createRoot as createReactRoot,
  root,
  setRoot,
  unmount,
} from '../../support/ui/dom.mjs';

const { useEffect, useState } = await import('react');

const m = await loadModule('tests/ui/account/user-language-modules.ts', 'language', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  supabaseClient: 'globalThis.__languageFixture.client',
});

const createRoot = shellRoot({ createRoot: createReactRoot, createElement: h, AppProviders: m.AppProviders });
let fixture, renderUser;

after(cleanupModules);

const user = (id = 'gardener', language = 'en') => ({
  id,
  email: `${id}@example.test`,
  user_metadata: { ui_language: language, display_name: 'Existing name' },
});

function setup(current = user()) {
  fixture = { user: structuredClone(current), updates: [], mounts: 0, signouts: 0 };
  fixture.client = {
    auth: {
      getSession: async () => ({
        data: { session: { user: structuredClone(fixture.user) } },
        error: fixture.sessionError ?? null,
      }),
      updateUser: async (attributes) => {
        fixture.updates.push(attributes);
        if (fixture.gate) await fixture.gate;
        if (fixture.error) return { data: { user: null }, error: fixture.error };
        fixture.user.user_metadata = { ...fixture.user.user_metadata, ...attributes.data };
        return { data: { user: structuredClone(fixture.user) }, error: null };
      },
      signOut: async () => {
        fixture.signouts++;
        return { error: null };
      },
    },
  };
  globalThis.__languageFixture = fixture;
}

// An editor with an Undo history of its own, which a remount would lose.
function Editor() {
  const { t } = m.useI18n();
  const [edits, setEdits] = useState({ text: 'Initial', past: [] });
  useEffect(() => {
    fixture.mounts++;
  }, []);
  return h(
    'div',
    null,
    h('p', { id: 'translated-label' }, t('editor.addBed')),
    h('input', {
      id: 'editor-field',
      value: edits.text,
      onChange: (event) => setEdits({ text: event.target.value, past: [...edits.past, edits.text] }),
    }),
    h(
      'button',
      {
        onClick: () => setEdits({ text: edits.past.at(-1), past: edits.past.slice(0, -1) }),
        disabled: !edits.past.length,
      },
      'Undo fixture',
    ),
  );
}

// As App.tsx does: the language provider starts again for another account.
function SignedIn({ menu }) {
  const { user } = m.useSession();
  return h(
    m.UserLanguageProvider,
    { key: user.id },
    h(
      m.WorkspaceNavigationProvider,
      { destination: 'gardens', onNavigate: () => {} },
      menu ? h(m.WorkspaceMenu) : h(m.AccountPanel),
      h(Editor),
    ),
  );
}

// The account service is the real one over the fixture's client. The session is the test's own,
// so that a test can report another account or a changed one with `renderUser`.
async function render(current = fixture.user, menu = false) {
  if (!root) setRoot(createRoot(document.getElementById('root')));
  const session = signedIn(m.toAppUser(current));
  renderUser = (account) => session.show(m.toAppUser(account));
  const screen = h(m.SessionProvider, { store: session }, h(SignedIn, { menu }));
  await act(async () => root.render(h(m.AuthServiceProvider, { service: m.supabaseAuth }, screen)));
}

const button = (label) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent.trim() === label || item.getAttribute('aria-label') === label,
  );

async function click(label) {
  assert.ok(button(label), label);
  await act(async () => button(label).click());
}

async function change(id, value) {
  await act(async () => {
    const field = document.getElementById(id);
    assert.ok(field, id);
    Object.getOwnPropertyDescriptor(
      field.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype,
      'value',
    ).set.call(field, value);
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

test('Account offers English, Italian and browser language and saves a per-user metadata key without remounting drafts', async () => {
  setup();
  await render();
  assert.equal(document.getElementById('account-interface-language').value, 'en');
  await change('editor-field', 'Open draft');
  await change('account-interface-language', 'it');
  assert.equal(document.documentElement.lang, 'it');
  assert.equal(document.getElementById('translated-label').textContent, 'Aggiungi proda');
  assert.equal(document.getElementById('editor-field').value, 'Open draft');
  assert.equal(fixture.mounts, 1);
  assert.deepEqual(fixture.updates, [{ data: { ui_language: 'it' } }]);
  assert.equal(fixture.user.user_metadata.display_name, 'Existing name');
  await click('Undo fixture');
  assert.equal(document.getElementById('editor-field').value, 'Initial');
  await unmount();
  await render(fixture.user);
  assert.equal(document.documentElement.lang, 'it');
  assert.equal(document.getElementById('account-interface-language').value, 'it');
  assert.equal(fixture.updates.length, 1);
});

test('the selector is reachable from the main-header Menu and Account in both languages', async () => {
  setup();
  await render(fixture.user, true);
  await click('App menu');
  await click('Account');
  assert.ok(document.getElementById('account-interface-language'));
  await change('account-interface-language', 'it');
  assert.ok(button('Esci'));
  assert.ok(button('Chiudi'));
  assert.equal(document.querySelector('dialog h2').textContent, 'Account');
  await click('Chiudi');
  await click('Menu dell’app');
  await click('Account');
  assert.equal(document.getElementById('account-interface-language').value, 'it');
});

test('pending language writes block duplicates and sign-out; failure retains the current language and allows retry', async () => {
  setup();
  await render();
  let finish;
  fixture.gate = new Promise((resolve) => {
    finish = resolve;
  });
  fixture.error = Error('Offline');
  await change('account-interface-language', 'it');
  assert.equal(document.getElementById('account-interface-language').disabled, true);
  assert.equal(button('Sign out').disabled, true);
  await change('account-interface-language', 'it');
  await click('Sign out');
  assert.equal(fixture.updates.length, 1);
  assert.equal(fixture.signouts, 0);
  await act(async () => finish());
  assert.equal(document.documentElement.lang, 'en');
  assert.equal(document.getElementById('account-interface-language').value, 'en');
  assert.match(document.body.textContent, /Could not save your language/);
  fixture.error = null;
  fixture.gate = null;
  await change('account-interface-language', 'it');
  assert.equal(document.documentElement.lang, 'it');
  assert.equal(fixture.updates.length, 2);
  assert.doesNotMatch(document.body.textContent, /Could not save your language/);
});

// The session the browser holds belongs to another account: someone signed in in another tab.
for (const [language, words] of [
  ['en', /Your account changed\. Open Account again\./],
  ['it', /Il tuo account è cambiato\. Apri di nuovo Account\./],
])
  test(`a language change after the account changed in another tab says so (${language})`, async () => {
    setup(user('gardener', language));
    await render();
    fixture.user = user('other', language);
    await change('account-interface-language', language === 'en' ? 'it' : 'en');
    assert.match(document.querySelector('[role="alert"]').textContent, words);
    assert.equal(fixture.updates.length, 0);
    assert.equal(document.getElementById('account-interface-language').value, language);
  });

test('browser defaults and account metadata updates stay isolated by user', async () => {
  for (const value of [undefined, null, 'de', 'IT', '<script>'])
    assert.equal(m.parseInterfaceLanguage(value), 'system');
  setup(user('first', 'unsupported'));
  await render();
  assert.equal(document.getElementById('account-interface-language').value, 'system');
  assert.equal(document.documentElement.lang, 'en');
  assert.equal(fixture.updates.length, 0);
  await act(async () => renderUser(user('first', 'it')));
  assert.equal(document.documentElement.lang, 'it');
  assert.equal(fixture.mounts, 1);
  fixture.user = user('second', 'en');
  await act(async () => renderUser(fixture.user));
  assert.equal(document.documentElement.lang, 'en');
  assert.equal(document.getElementById('account-interface-language').value, 'en');
  assert.equal(fixture.updates.length, 0);
});

test('language persistence rejects signed-out or switched users and unsupported values before updating metadata', async () => {
  setup();
  await assert.rejects(m.supabaseAuth.updateLanguage('other', 'it'), /account changed/);
  assert.equal(fixture.updates.length, 0);
  await assert.rejects(m.supabaseAuth.updateLanguage('gardener', 'fr'), { kind: 'invalid' });
  assert.equal(fixture.updates.length, 0);
  fixture.sessionError = Error('Session unavailable');
  await assert.rejects(m.supabaseAuth.updateLanguage('gardener', 'it'), /Could not connect\. Check your connection/);
  assert.equal(fixture.updates.length, 0);
});
