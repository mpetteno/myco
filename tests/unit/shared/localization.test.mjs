import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const module = await loadModule('tests/unit/shared/localization-modules.ts', 'i18n', {
  external: ['react', 'react/jsx-runtime'],
});

after(cleanupModules);

// Fixture translations exercise the extension API alongside shipped suggestion messages.
const messages = {
  ...module.messageTables,
  it: {
    'draft.new': 'Nuova bozza di prova',
    'error.conflict': 'Il piano è cambiato. Ricaricalo.',
    'error.offline': 'Connessione non disponibile.',
    'record.invalidTitle': 'Inserisci un titolo.',
  },
};

test('regional languages resolve to registered languages and unsupported or invalid locales fall back to English', () => {
  assert.equal(module.createI18n('it-IT', messages).locale, 'it');
  assert.equal(module.createI18n('IT', messages).t('draft.new'), messages.it['draft.new']);
  for (const locale of ['fr-FR', 'not_a_locale', '']) assert.equal(module.createI18n(locale, messages).locale, 'en');
  assert.equal(module.createI18n('it').locale, 'it');
  assert.equal(module.createI18n('it').t('suggestions.today'), 'Oggi');
});

test('missing translations use English and interpolation preserves values literally', () => {
  const { t } = module.createI18n('it-IT', messages);
  assert.equal(t('record.notesLimit'), 'Keep event notes within 2000 characters.');
  assert.ok(t('workspace.current', { date: t('draft.new') }).includes(messages.it['draft.new']));
  assert.ok(t('workspace.current', { date: '<$&> {another}' }).includes('<$&> {another}'));
});

test("a check's refusal is a key, worded in the language of the screen that shows it", () => {
  const details = { date: '2026-11-17', title: '', notes: '' },
    refusal = module.validateRecordDetails(details);
  assert.equal(module.messageText(module.createI18n('it', messages).t, refusal), 'Inserisci un titolo.');
  assert.equal(module.messageText(module.english, refusal), 'Enter a title of 1 to 120 characters.');
});

test('all shipped messages have Italian text and matching interpolation fields', () => {
  const keys = Object.keys(module.messageTables.en);
  assert.deepEqual(Object.keys(module.messageTables.it).sort(), [...keys].sort());
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const key of keys) {
    assert.ok(Object.hasOwn(module.messageTables.it, key), `Missing Italian message: ${key}`);
    assert.ok(module.messageTables.it[key].trim(), `Empty Italian message: ${key}`);
    assert.deepEqual(placeholders(module.messageTables.it[key]), placeholders(module.messageTables.en[key]), key);
  }
  assert.equal(
    module.createI18n('it-IT').t('editor.chooseGarden', { name: '<$&> {other}' }),
    'Scegli orto. Orto attuale: <$&> {other}.',
  );
});

test('one word for each idea on screen, in both languages', () => {
  const naming = (locale, word) =>
    Object.entries(module.messageTables[locale]).flatMap(([key, text]) => (word.test(text) ? [key] : []));
  assert.deepEqual(naming('en', /\bvariet(?:y|ies)\b/i), [], 'English says cultivar');
  assert.deepEqual(naming('it', /\b(?:lo|allo|dello|nello) storico\b|^Storico\b/i), [], 'Italian says cronologia');
  assert.notEqual(
    module.messageTables.it['phone.recap'],
    module.messageTables.it['editor.summary'],
    'the phone tab and the summary panel have a word each',
  );
});
