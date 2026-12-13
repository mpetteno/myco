import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { after, afterEach, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { JSDOM } from 'jsdom';
import { build } from 'vite';
const dom = new JSDOM('<html lang="en"><div id="root"></div></html>', { url: 'http://localhost/' });
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'HTMLInputElement', 'HTMLSelectElement', 'Event'])
  globalThis[key] = dom.window[key];
window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
};
window.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement: h, useState, useEffect } = await import('react'),
  { createRoot } = await import('react-dom/client');
mkdirSync('node_modules/.tmp', { recursive: true });
const directory = mkdtempSync(resolve('node_modules/.tmp/myco-user-language-'));
const stub = join(directory, 'client.mjs');
writeFileSync(stub, 'export const getSupabaseClient=()=>globalThis.__languageFixture.client;');
const result = await build({
  configFile: false,
  envFile: false,
  logLevel: 'silent',
  plugins: [
    {
      name: 'language-fixture',
      enforce: 'pre',
      resolveId(source) {
        if (source.endsWith('/supabase/client')) return stub;
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    lib: { entry: 'tests/i18n/user-language-modules.ts', formats: ['es'] },
    rolldownOptions: { external: ['react', 'react-dom', 'react/jsx-runtime'] },
  },
});
const file = join(directory, 'language.mjs');
writeFileSync(file, (Array.isArray(result) ? result[0] : result).output.find((item) => item.type === 'chunk').code);
const m = await import(pathToFileURL(file).href);
let root, fixture, renderUser;
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
});
after(() => {
  dom.window.close();
  rmSync(directory, { recursive: true, force: true });
});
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
function Editor() {
  const { t } = m.useI18n(),
    edits = m.useUndoState({ text: 'Initial' });
  useEffect(() => {
    fixture.mounts++;
  }, []);
  return h(
    'div',
    null,
    h('p', { id: 'translated-label' }, t('editor.addBed')),
    h('input', {
      id: 'editor-field',
      value: edits.value.text,
      onChange: (event) => edits.setValue({ text: event.target.value }),
    }),
    h('button', { onClick: edits.undo, disabled: !edits.canUndo }, 'Undo fixture'),
  );
}
async function render(current = fixture.user, menu = false) {
  root ??= createRoot(document.getElementById('root'));
  renderUser = (account = current) => {
    const value = m.toAppUser(account);
    root.render(
      h(
        m.UserLanguageProvider,
        { key: value.id, user: value },
        h(
          m.WorkspaceNavigation,
          { destination: 'gardens', onNavigate: () => {}, user: value },
          menu ? h(m.WorkspaceNav) : h(m.AccountPanel, { user: value }),
          h(Editor),
        ),
      ),
    );
  };
  await act(async () => renderUser());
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
  await act(async () => root.unmount());
  root = null;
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
  await assert.rejects(m.supabaseAuth.updateLanguage('gardener', 'fr'), /Unsupported/);
  assert.equal(fixture.updates.length, 0);
  fixture.sessionError = Error('Session unavailable');
  await assert.rejects(m.supabaseAuth.updateLanguage('gardener', 'it'), /Session unavailable/);
  assert.equal(fixture.updates.length, 0);
});
