import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { build } from 'vite';

mkdirSync('node_modules/.tmp', { recursive: true });
const directory = mkdtempSync(resolve('node_modules/.tmp/myco-i18n-'));
const result = await build({
  configFile: false,
  envFile: false,
  logLevel: 'silent',
  build: {
    write: false,
    minify: false,
    lib: { entry: 'tests/i18n/modules.ts', formats: ['es'] },
    rolldownOptions: { external: ['react', 'react/jsx-runtime'] },
  },
});
const file = join(directory, 'i18n.mjs');
writeFileSync(file, (Array.isArray(result) ? result[0] : result).output.find((item) => item.type === 'chunk').code);
const module = await import(pathToFileURL(file).href);
after(() => rmSync(directory, { recursive: true, force: true }));
// Fixture translations exercise the extension API alongside shipped suggestion messages.
const messages = {
  ...module.catalogues,
  it: {
    'workspace.newDraft': 'Nuova bozza di prova',
    'history.conflict': 'Il piano è cambiato. Ricaricalo.',
    'history.connection': 'Connessione non disponibile.',
    'validation.eventTitle': 'Inserisci un titolo.',
  },
};
test('regional languages resolve to registered catalogues and unsupported or invalid locales fall back to English', () => {
  assert.equal(module.createI18n('it-IT', messages).locale, 'it');
  assert.equal(module.createI18n('IT', messages).t('workspace.newDraft'), messages.it['workspace.newDraft']);
  for (const locale of ['fr-FR', 'not_a_locale', '']) assert.equal(module.createI18n(locale, messages).locale, 'en');
  assert.equal(module.createI18n('it').locale, 'it');
  assert.equal(module.createI18n('it').t('suggestions.today'), 'Oggi');
});

test('missing translations use English and interpolation preserves values literally', () => {
  const { t } = module.createI18n('it-IT', messages);
  assert.equal(t('validation.eventNotes'), 'Keep event notes within 2000 characters.');
  assert.ok(t('workspace.current', { date: t('workspace.newDraft') }).includes(messages.it['workspace.newDraft']));
  assert.ok(t('workspace.current', { date: '<$&> {another}' }).includes('<$&> {another}'));
});

test('validation uses the provided language while non-UI callers keep English defaults', () => {
  const details = { date: '2026-11-17', title: '', notes: '' },
    t = module.createI18n('it', messages).t;
  assert.equal(module.validateEventDetails(details, t), 'Inserisci un titolo.');
  assert.equal(module.validateEventDetails(details), 'Enter a title of 1 to 120 characters.');
});

test('all shipped messages have Italian text and matching interpolation fields', () => {
  const keys = Object.keys(module.catalogues.en);
  assert.deepEqual(Object.keys(module.catalogues.it).sort(), [...keys].sort());
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const key of keys) {
    assert.ok(Object.hasOwn(module.catalogues.it, key), `Missing Italian message: ${key}`);
    assert.ok(module.catalogues.it[key].trim(), `Empty Italian message: ${key}`);
    assert.deepEqual(placeholders(module.catalogues.it[key]), placeholders(module.catalogues.en[key]), key);
  }
  assert.equal(
    module.createI18n('it-IT').t('editor.chooseGarden', { name: '<$&> {other}' }),
    'Scegli orto. Orto attuale: <$&> {other}.',
  );
});
