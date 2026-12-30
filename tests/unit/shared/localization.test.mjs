import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { readSource, sourceFiles } from '../../support/source-tree.mjs';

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

test('one thing is counted in the singular, any other number in the plural', () => {
  const en = module.createI18n('en').t,
    it = module.createI18n('it').t;
  assert.equal(en('editor.plants', { count: 1 }), '1 plant');
  assert.equal(en('editor.plants', { count: 0 }), '0 plants');
  assert.equal(en('editor.plants', { count: 2 }), '2 plants');
  assert.equal(it('editor.plants', { count: 1 }), '1 pianta');
  assert.equal(it('editor.plants', { count: 2 }), '2 piante');
  assert.equal(en('editor.rows', { count: 1 }), '1 row');
  assert.equal(it('editor.rows', { count: 1 }), '1 fila');
  assert.equal(en('editor.areaPlantCount', { plants: 1, rows: 1 }), '1 plant in 1 row');
  assert.equal(en('mulch.areaNumbers', { count: 1, numbers: '3' }), 'area 3');
  assert.equal(it('mulch.areaNumbers', { count: 2, numbers: '1 e 3' }), 'aree 1 e 3');
  assert.equal(en('calendar.dayActivities', { date: 'Dec 23, 2026', count: 1 }), 'Dec 23, 2026, 1 activity');
  assert.equal(en('seedbed.total', { count: 1 }), '1 seed to sow');
  assert.equal(it('seedbed.total', { count: 1 }), '1 seme da seminare');
});

test('a word chosen by a count may hold the count, so that one is said without its number', () => {
  const en = module.createI18n('en').t,
    it = module.createI18n('it').t;
  assert.equal(en('catalogue.careEvery', { days: 1 }), 'every day');
  assert.equal(en('catalogue.careEvery', { days: 2 }), 'every 2 days');
  assert.equal(en('catalogue.careEvery', { days: 1000 }), 'every 1,000 days');
  assert.equal(it('catalogue.careEvery', { days: 1 }), 'ogni giorno');
  assert.equal(it('catalogue.careEvery', { days: 21 }), 'ogni 21 giorni');
});

test('a care and a turn that come back every day say "every day" in the plan and beside the areas too', () => {
  const en = module.createI18n('en').t,
    it = module.createI18n('it').t;
  assert.equal(en('care.thenEvery', { date: 'Jun 21', count: 1 }), 'Jun 21, then every day');
  assert.equal(en('care.thenEvery', { date: 'Jun 21', count: 7 }), 'Jun 21, then every 7 days');
  assert.equal(it('care.thenEvery', { date: '21 giu', count: 1 }), '21 giu, poi ogni giorno');
  assert.equal(it('care.thenEvery', { date: '21 giu', count: 7 }), '21 giu, poi ogni 7 giorni');
  assert.equal(en('editor.turnsEvery', { days: 1 }), 'every day');
  assert.equal(en('editor.turnsEvery', { days: 14 }), 'every 14 days');
  assert.equal(it('editor.turnsEvery', { days: 1 }), 'ogni giorno');
  assert.equal(it('editor.turnsEvery', { days: 14 }), 'ogni 14 giorni');
});

test('a word chosen by a count takes the values of the message, and reads nothing in a value put in', () => {
  const messages = { en: { 'editor.plants': '{count:{name} alone|{name} and {count} more}' } };
  const { t } = module.createI18n('en', messages);
  assert.equal(t('editor.plants', { count: 1, name: 'Basil' }), 'Basil alone');
  assert.equal(t('editor.plants', { count: 3, name: '{count} {count:a|b}' }), '{count} {count:a|b} and 3 more');
  assert.equal(t('editor.plants', { count: 3 }), '{name} and 3 more', 'a value not given stays as written');
});

test("a number in a message is written the reader's way", () => {
  assert.equal(module.createI18n('en').t('editor.plants', { count: 12500 }), '12,500 plants');
  assert.equal(module.createI18n('it').t('editor.plants', { count: 12500 }), '12.500 piante');
  assert.equal(module.createI18n('it').t('editor.defaultClearance', { distance: 12.5 }).includes('12,5 ·'), true);
});

test('a measure in a message keeps the decimals it has', () => {
  assert.equal(
    module.createI18n('en').t('catalogue.totalPercentage', { value: 99.9999 }).startsWith('Total: 99.9999%'),
    true,
  );
  assert.equal(module.createI18n('it').t('catalogue.totalPercentage', { value: 99.9999 }).includes('99,9999%'), true);
});

test('a count goes to its message as a number, which chooses the word', () => {
  const counted = Object.entries(module.messageTables.en).flatMap(([key, text]) =>
    [...text.matchAll(/\{(\w+):[^}]*\|/g)].map(([, name]) => ({ key, name })),
  );
  assert.ok(counted.length > 10);
  const written = sourceFiles('src').flatMap((path) => {
    const source = readSource(path);
    return counted
      .filter(({ key, name }) =>
        new RegExp(
          `'${key.replace('.', '\\.')}', \\{[^}]*\\b${name}: [^,}]*(format\\w*|toString|String|toLocaleString)\\(`,
        ).test(source),
      )
      .map(({ key }) => `${path}: ${key}`);
  });
  assert.deepEqual(written, []);
});

test('one word for each thing in the messages and in Help', () => {
  // What Help shows: its keywords are searched, never shown, and keep the other words.
  const helpTexts = ({ intro, topics }) => [
    ['guide.intro', [intro.description, ...intro.workflow].join('\n')],
    ...Object.entries(topics).map(([id, { title, summary, details }]) => [id, [title, summary, ...details].join('\n')]),
  ];
  const texts = {
    en: [...Object.entries(module.messageTables.en), ...helpTexts(module.englishGuide)],
    it: [...Object.entries(module.messageTables.it), ...helpTexts(module.italianGuide)],
  };
  const words = [
    ['it', /memorizz/i, 'salvare'],
    ['it', /\bcultivar\b/i, 'varietà'],
    ['it', /grupp[oi]\b[^.]*\bsemina/i, 'lotto di semina'],
    ['it', /giardin/i, 'orto'],
    ['it', /semenziaio/i, 'semenzaio'],
    ['it', /messa a dimora diretta/i, 'semina diretta'],
    ['it', /miscel[ae]\b/i, 'miscuglio'],
    ['it', /aiuol/i, 'proda'],
    ['it', /coltura da raccolto/i, 'coltura da raccolta'],
    ['en', /\bbins?\b/i, 'composter'],
    ['en', /direct planting/i, 'direct sowing'],
    ['en', /draft picker|reopen the picker/i, 'the list of drafts'],
  ];
  const old = words.flatMap(([locale, word, instead]) =>
    texts[locale].flatMap(([key, text]) => (word.test(text) ? [`${locale} ${key}: ${instead}`] : [])),
  );
  assert.deepEqual(old, []);
  assert.equal(
    module.messageTables.it['suggestions.regionMissing'],
    'Imposta la regione in Impostazioni dell’orto per attivare i consigli stagionali.',
  );
  assert.notEqual(module.messageTables.it['photo.uploadFailed'], module.messageTables.it['photo.loadFailed']);
  assert.equal(module.messageTables.it['photo.uploadFailed'], 'Impossibile inviare la foto. Riprova.');
});

// The days 8 and 11 take "l’" where the others take "il": a date stands after a colon or a dot.
test('no Italian message puts a date after an article', () => {
  const written = Object.entries(module.messageTables.it).filter(([, text]) => /\b(il|del|dal|al) \{date\}/.test(text));
  assert.deepEqual(
    written.map(([key]) => key),
    [],
  );
});

test('Help names the buttons and sections there are', () => {
  const whole = ({ topics }) =>
    Object.values(topics)
      .flatMap(({ title, summary, details }) => [title, summary, ...details])
      .join('\n');
  const english = whole(module.englishGuide);
  const italian = whole(module.italianGuide);
  assert.doesNotMatch(
    english,
    /Open Maintenance|Show month grid|Clear area plan|catalogue reference refresh|use the reference controls/,
  );
  assert.doesNotMatch(
    italian,
    /Apri Manutenzione|griglia mensile|Svuota il piano delle aree|perdita o scarto|Precedente e Successivo\b/,
  );
  const named = ['editor.deleteAllAreas', 'mulch.useCatalogueSettings', 'record.saveCorrection'];
  for (const key of named) {
    assert.ok(english.includes(module.messageTables.en[key]), `Help names ${key}`);
    assert.ok(italian.includes(module.messageTables.it[key]), `Help names ${key} in Italian`);
  }
});

test('Help names an area’s format, plant maximum and lock, close relatives and the catalogue’s filters as the screens do', () => {
  const named = {
    rows: ['catalogue.formatOptional', 'catalogue.label.formats', 'editor.maxPlants'],
    areas: ['editor.lockPlants', 'editor.maxPlants'],
    advice: ['editor.relatives', 'editor.bedSummary'],
    catalogue: [
      'catalogue.label.formats',
      'catalogue.label.family',
      'catalogue.label.crop',
      'catalogue.allFamilies',
      'catalogue.allCrops',
      'catalogue.showInCrops',
      'catalogue.showInCultivars',
    ],
  };
  for (const [locale, { topics }] of [
    ['en', module.englishGuide],
    ['it', module.italianGuide],
  ]) {
    for (const [topic, keys] of Object.entries(named)) {
      const text = topics[topic].details.join('\n');
      for (const key of keys)
        assert.ok(text.includes(module.messageTables[locale][key]), `Help names ${key} in ${topic} (${locale})`);
    }
    // The reason a crop idea gives, as it reads once the family, the distance and the crop are filled in.
    const [reason] = module.messageTables[locale]['suggestions.familyNear'].split(' (');
    assert.ok(
      topics.advice.details.join('\n').includes(`${reason} (`),
      `Help names suggestions.familyNear (${locale})`,
    );
  }
});

// Help in each language, with the code of the language.
const guides = [
  ['en', module.englishGuide],
  ['it', module.italianGuide],
];

test('Help says first that the care is indicative and that a treatment follows its label', () => {
  const languages = [
    [module.englishGuide, /^The care is indicative\..*the label of the product decides/],
    [module.italianGuide, /^Le cure sono indicative\..*decide l’etichetta del prodotto/],
  ];
  for (const [{ topics }, disclaimer] of languages) assert.match(topics.care.summary, disclaimer);
});

test('Help on the care names the buttons of its list', () => {
  const named = [
    'catalogue.careRules',
    'catalogue.label.watering_notes',
    'menu.todaysWork',
    'care.due',
    'care.done',
    'care.plan',
    'care.recordDone',
    'care.skip',
    'care.stopFollowing',
    'care.followAgain',
    'care.guidance',
    'care.stateDue',
  ];
  for (const [locale, { topics }] of guides) {
    const text = topics.care.details.join('\n');
    for (const key of named)
      assert.ok(text.includes(module.messageTables[locale][key]), `Help names ${key} (${locale})`);
    // The two that carry a number or a date, without them.
    for (const key of ['care.notFollowed', 'care.scheduleNext']) {
      const [words] = module.messageTables[locale][key].split(/[:(]/);
      assert.ok(text.includes(words.trim()), `Help names ${key} (${locale})`);
    }
  }
});

test('Help says first that the advice on mulching is indicative', () => {
  const languages = [
    [module.englishGuide, /^The advice on mulching is indicative\..*without knowing your weather/],
    [module.italianGuide, /^I consigli sulla pacciamatura sono indicativi\..*senza conoscere il tuo meteo/],
  ];
  for (const [{ topics }, disclaimer] of languages) assert.match(topics.mulchAdvice.summary, disclaimer);
});

test('Help on mulching names what the screens call it', () => {
  const named = [
    'catalogue.careRules',
    'catalogue.option.mulch',
    'catalogue.option.advised',
    'catalogue.option.optional',
    'catalogue.option.avoid',
    'catalogue.option.loose',
    'catalogue.option.sheet',
    'editor.mulchAreas',
    'mulch.advice',
    'planning.useSuggestedDates',
    'care.due',
    'care.skip',
    'care.stopFollowing',
  ];
  for (const [locale, { topics }] of guides) {
    const text = topics.mulchAdvice.details.join('\n');
    for (const key of named)
      assert.ok(text.includes(module.messageTables[locale][key]), `Help names ${key} (${locale})`);
    // The one that carries a date, without it.
    const [words] = module.messageTables[locale]['planning.useSuggestedDate'].split(' ·');
    assert.ok(text.includes(words), `Help names planning.useSuggestedDate (${locale})`);
  }
});

test('Help says first that the doses of the base dressing are indicative', () => {
  const languages = [
    [module.englishGuide, /indicative.*without knowing your soil/],
    [module.italianGuide, /indicative.*senza conoscere il tuo terreno/],
  ];
  for (const [{ topics }, disclaimer] of languages) assert.match(topics.dressing.summary, disclaimer);
});

test('Help gives the doses the base dressing is worked out with', () => {
  const fields = ['base_compost_kg', 'base_manure_kg', 'base_pellets_g'];
  for (const [locale, { topics }] of guides) {
    const doses = topics.dressing.details.find((detail) => detail.includes('250 g'));
    const said = [...doses.matchAll(/([\d.,]+) k?g/g)].map(([, amount]) => amount);
    const used = ['abundant', 'medium', 'low'].flatMap((level) =>
      fields.map((field) => module.usualCareDose(field, level)).filter(Boolean),
    );
    assert.deepEqual(
      said,
      used.map((amount) => amount.toLocaleString(locale)),
    );
  }
});
