import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const module = await loadModule('tests/unit/shared/localization-modules.ts', 'i18n', {
  external: ['react', 'react/jsx-runtime'],
});

after(cleanupModules);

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

test("a check's refusal is a key, worded in the language of the screen that shows it", () => {
  const details = { date: '2026-11-17', title: '', notes: '' },
    refusal = module.validateEventDetails(details);
  assert.equal(module.messageText(module.createI18n('it', messages).t, refusal), 'Inserisci un titolo.');
  assert.equal(module.messageText(module.english, refusal), 'Enter a title of 1 to 120 characters.');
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

test(
  'one word for each idea on screen, in both languages',
  { todo: 'red: the screens still use two words for some ideas (Stage 7)' },
  () => {
    const naming = (locale, word) =>
      Object.entries(module.catalogues[locale]).flatMap(([key, text]) => (word.test(text) ? [key] : []));
    assert.deepEqual(naming('en', /\bvariet(?:y|ies)\b/i), [], 'English says cultivar');
    assert.deepEqual(naming('it', /\b(?:lo|allo|dello|nello) storico\b|^Storico\b/i), [], 'Italian says cronologia');
    assert.notEqual(
      module.catalogues.it['phone.recap'],
      module.catalogues.it['editor.summary'],
      'the phone tab and the summary panel have a word each',
    );
  },
);
