/*
 * The care rules of a crop or a cultivar: what it has of its own and what it inherits, those it
 * follows, the rows the crop editor makes of them and what a save sends, and their timing in words.
 * See docs/catalogues.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { careRule } from '../../support/fixtures/care.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const care = await loadModule('src/domain/catalogue/careRules.ts', 'care-rules');
const draft = await loadModule('src/features/catalogue/plants/utils/careRuleDraft.ts', 'care-rules-draft');
const editor = await loadModule('tests/support/modules/reference.ts', 'care-rules-editor');
const timing = await loadModule('src/features/catalogue/utils/careTiming.ts', 'care-rules-timing');
const i18n = await loadModule('src/shared/i18n/i18n.ts', 'care-rules-i18n');
after(cleanupModules);

const rule = (id, owner, values = {}) => careRule({ id, name: id, ...owner, ...values });

const tomato = { familyId: 'solanaceae', cropId: 'tomato' };
const datterino = { ...tomato, cultivarId: 'datterino' };

const hoe = rule('hoe', { family_id: 'solanaceae' });
const feed = rule('feed', { crop_id: 'tomato' }, { kind: 'feeding', start_days: 21, repeat_days: 21 });
const thin = rule('thin', { cultivar_id: 'datterino' });

const others = [
  rule('other family', { family_id: 'cucurbitaceae' }),
  rule('other crop', { crop_id: 'pepper' }),
  rule('other cultivar', { cultivar_id: 'san marzano' }),
];

// Each rule by the ids of its root, the entry's own rule and the inherited one.
const ids = (list) => list.map(({ root, own, inherited }) => [root.id, own?.id, inherited?.id]);

test('a crop has its own rules and its family’s, a cultivar those of its crop too, and nothing of others', () => {
  const rules = [hoe, feed, thin, ...others];
  assert.deepEqual(ids(care.careRulesOf(rules, tomato)), [
    ['feed', 'feed', undefined],
    ['hoe', undefined, 'hoe'],
  ]);
  assert.deepEqual(ids(care.careRulesOf(rules, datterino)), [
    ['feed', undefined, 'feed'],
    ['hoe', undefined, 'hoe'],
    ['thin', 'thin', undefined],
  ]);
  assert.deepEqual(care.careRulesOf(rules, { cropId: 'leek' }), []);
});

test('the nearest owner’s version of a rule stands for it: the cultivar’s, then the crop’s', () => {
  const cropHoe = rule('crop hoe', { crop_id: 'tomato' }, { replaces_id: 'hoe' });
  const cultivarHoe = rule('cultivar hoe', { cultivar_id: 'datterino' }, { replaces_id: 'hoe', applies: false });
  const cultivarFeed = rule('cultivar feed', { cultivar_id: 'datterino' }, { replaces_id: 'feed' });
  const rules = [hoe, feed, cropHoe, cultivarHoe, cultivarFeed];
  assert.deepEqual(ids(care.careRulesOf(rules, tomato)), [
    ['feed', 'feed', undefined],
    ['hoe', 'crop hoe', 'hoe'],
  ]);
  assert.deepEqual(ids(care.careRulesOf(rules, datterino)), [
    ['feed', 'cultivar feed', 'feed'],
    ['hoe', 'cultivar hoe', 'crop hoe'],
  ]);
  // A cultivar without a version of its own takes its crop's.
  assert.deepEqual(ids(care.careRulesOf(rules, { ...tomato, cultivarId: 'san marzano' })), [
    ['feed', undefined, 'feed'],
    ['hoe', undefined, 'crop hoe'],
  ]);
});

test('the rules are read by kind, then by the day they start, then by name', () => {
  const rules = [
    rule('b', { crop_id: 'tomato' }, { kind: 'treatment' }),
    rule('late', { crop_id: 'tomato' }, { kind: 'feeding', start_days: 40 }),
    rule('a', { crop_id: 'tomato' }, { kind: 'treatment' }),
    rule('early', { crop_id: 'tomato' }, { kind: 'feeding', start_days: 0 }),
    rule('advice', { crop_id: 'tomato' }, { kind: 'feeding' }),
  ];
  assert.deepEqual(
    care.careRulesOf(rules, tomato).map(({ root }) => root.id),
    ['early', 'late', 'advice', 'a', 'b'],
  );
});

// Each followed rule by its own id and that of the rule first written.
const followed = (list) => list.map(({ rule: { id }, ruleId }) => [id, ruleId]);

const tomatoCrop = { id: 'tomato', familyId: 'solanaceae' };
const datterinoCrop = { ...tomatoCrop, cultivarId: 'datterino' };

test('a crop follows each rule as it has it: its own version, else the one it inherits', () => {
  const cropHoe = rule('crop hoe', { crop_id: 'tomato' }, { replaces_id: 'hoe' });
  const cultivarFeed = rule('cultivar feed', { cultivar_id: 'datterino' }, { replaces_id: 'feed' });
  const rules = [hoe, feed, thin, cropHoe, cultivarFeed, ...others];
  assert.deepEqual(followed(care.followedCareRules(rules, tomatoCrop)), [
    ['feed', 'feed'],
    ['crop hoe', 'hoe'],
  ]);
  assert.deepEqual(followed(care.followedCareRules(rules, datterinoCrop)), [
    ['cultivar feed', 'feed'],
    ['crop hoe', 'hoe'],
    ['thin', 'thin'],
  ]);
});

test('a crop does not follow a rule switched off for it, which its other cultivars still follow', () => {
  const cultivarHoe = rule('cultivar hoe', { cultivar_id: 'datterino' }, { replaces_id: 'hoe', applies: false });
  assert.deepEqual(followed(care.followedCareRules([hoe, cultivarHoe], datterinoCrop)), []);
  assert.deepEqual(followed(care.followedCareRules([hoe, cultivarHoe], { ...tomatoCrop, cultivarId: 'san marzano' })), [
    ['hoe', 'hoe'],
  ]);
});

test('a crop that does not say its family follows the rules of the family the catalogue gives it', () => {
  const references = {
    care_rules: [hoe, feed, ...others],
    plantCatalogue: { crops: [{ id: 'tomato', familyId: 'solanaceae' }] },
  };
  assert.deepEqual(followed(care.catalogueCareRules(references, { id: 'tomato' })), [
    ['feed', 'feed'],
    ['hoe', 'hoe'],
  ]);
});

test('a crop the catalogue does not have follows the rules written for it alone', () => {
  const references = { care_rules: [hoe, feed], plantCatalogue: { crops: [] } };
  assert.deepEqual(followed(care.catalogueCareRules(references, { id: 'tomato' })), [['feed', 'feed']]);
});

test('a source is a web address, and nothing that a link could run', () => {
  for (const url of ['https://www.ortomio.it/piante-da-orto/pomodoro', 'http://example.test/a?b=1'])
    assert.equal(care.isCareSource(url), true, url);
  for (const url of ['', 'ortomio.it', 'javascript:alert(1)', 'https://', 'https://a b', ' https://example.test'])
    assert.equal(care.isCareSource(url), false, url);
});

test('the editor has a row for each rule: the entry’s own, and a copy of each it inherits', () => {
  const rows = draft.careRuleRows([hoe, feed], tomato);
  assert.deepEqual(
    rows.map((row) => [row.key, row.inherited, row.original?.id, row.source?.id]),
    [
      ['care-feed', false, 'feed', undefined],
      ['care-hoe', true, undefined, 'hoe'],
    ],
  );
  assert.deepEqual(rows[0].values, {
    kind: 'feeding',
    name: 'feed',
    notes: '',
    condition_notes: '',
    start_days: '21',
    repeat_days: '21',
    end_days: '',
    start_month: '',
    end_month: '',
    product_category_id: '',
    source_url: '',
    sowing_start_days: '',
    then_name: '',
    then_days: '',
    mulch_advice: '',
    mulch_form: '',
    applies: 'true',
    replaces_id: '',
    origin: '',
  });
  assert.deepEqual(
    [rows[1].values.applies, rows[1].values.replaces_id, rows[1].values.origin],
    ['true', 'hoe', 'family'],
  );
});

test('a rule a crop leaves out stays a row of the crop, to take it back, but is no row of its cultivars', () => {
  const cropLeaves = rule('crop leaves', { crop_id: 'tomato' }, { replaces_id: 'hoe', applies: false });
  const left = draft.careRuleRows([hoe, feed, cropLeaves], tomato).find((row) => row.key === 'care-hoe');
  assert.deepEqual([left.values.applies, left.original.id, left.inherited], ['false', 'crop leaves', false]);
  assert.deepEqual(
    draft.careRuleRows([hoe, feed, cropLeaves], datterino).map((row) => [row.key, row.values.origin]),
    [['care-feed', 'crop']],
  );
});

test('a save sends a rule for the entry that is edited, with numbers and empty values as the table holds them', () => {
  const values = {
    ...draft.newCareRule('care-new').values,
    name: ' Shade net ',
    kind: 'protection',
    start_month: '6',
    end_month: '8',
    start_days: '0',
    source_url: ' https://example.test ',
  };
  const sent = draft.careRuleDetails(values, { cropId: 'tomato' });
  assert.deepEqual(sent, {
    family_id: null,
    crop_id: 'tomato',
    cultivar_id: null,
    replaces_id: null,
    applies: true,
    kind: 'protection',
    name: 'Shade net',
    notes: '',
    condition_notes: '',
    start_days: 0,
    repeat_days: null,
    end_days: null,
    start_month: 6,
    end_month: 8,
    product_category_id: null,
    source_url: 'https://example.test',
    mulch_advice: null,
    mulch_form: null,
    sowing_start_days: null,
    then_name: null,
    then_days: null,
  });
  const ofCultivar = draft.careRuleDetails(
    { ...values, replaces_id: 'hoe', applies: 'false' },
    { cropId: 'tomato', cultivarId: 'datterino' },
  );
  assert.deepEqual(
    [ofCultivar.crop_id, ofCultivar.cultivar_id, ofCultivar.replaces_id, ofCultivar.applies],
    [null, 'datterino', 'hoe', false],
  );
});

test('a mulch rule is sent with what its advice can use: no days for a sheet, only its words for better without', () => {
  const values = {
    ...draft.newCareRule('care-new').values,
    kind: 'mulch',
    name: 'Straw',
    start_days: '14',
    sowing_start_days: '30',
    end_days: '60',
    start_month: '6',
    end_month: '8',
    // Left from the kind the rule had before: a mulch does not repeat and spreads no product.
    repeat_days: '7',
    product_category_id: 'products-organic',
  };
  const sent = (changed) => {
    const details = draft.careRuleDetails({ ...values, ...changed }, { cropId: 'tomato' });
    return [
      details.mulch_advice,
      details.mulch_form,
      details.start_days,
      details.sowing_start_days,
      details.end_days,
      details.start_month,
      details.repeat_days,
      details.product_category_id,
    ];
  };
  // Advised until another advice is chosen, and laid either way until one is.
  assert.deepEqual(sent({}), ['advised', null, 14, 30, 60, 6, null, null]);
  assert.deepEqual(sent({ mulch_advice: 'optional', mulch_form: 'loose' }), [
    'optional',
    'loose',
    14,
    30,
    60,
    6,
    null,
    null,
  ]);
  assert.deepEqual(sent({ mulch_form: 'sheet' }), ['advised', 'sheet', null, null, null, 6, null, null]);
  assert.deepEqual(sent({ mulch_advice: 'avoid', mulch_form: 'loose' }), [
    'avoid',
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  // Another kind of care keeps its own and has nothing of a mulch.
  const feeding = draft.careRuleDetails({ ...values, kind: 'feeding', mulch_advice: 'advised' }, { cropId: 'tomato' });
  assert.deepEqual(
    [feeding.mulch_advice, feeding.mulch_form, feeding.sowing_start_days, feeding.repeat_days],
    [null, null, null, 7],
  );
});

test('a source that is not a web address stops the save, but not on a rule that goes', () => {
  const row = (source, removed = false) => ({
    ...draft.newCareRule('care-new'),
    removed,
    values: { ...draft.newCareRule('care-new').values, source_url: source },
  });
  assert.equal(draft.careRuleProblem([row(''), row(' https://example.test ')]), undefined);
  assert.equal(draft.careRuleProblem([row('ortomio')]), 'catalogue.careSourceInvalid');
  assert.equal(draft.careRuleProblem([row('ortomio', true)]), undefined);
});

test('a second step is saved with its name and a day to come on, on a care that is done once', () => {
  const row = (values) => ({
    ...draft.newCareRule('care-new'),
    values: { ...draft.newCareRule('care-new').values, ...values },
  });
  const problem = (values) => draft.careRuleProblem([row(values)]);
  const cover = { start_days: '0', then_name: 'Uncover', then_days: '10' };
  assert.equal(problem(cover), undefined);
  assert.equal(problem({ start_month: '7', end_month: '8', then_name: 'Take it down' }), undefined);
  assert.equal(problem({ ...cover, then_name: ' ' }), 'catalogue.careThenNameMissing');
  assert.equal(problem({ ...cover, repeat_days: '7' }), 'catalogue.careThenNotAllowed');
  assert.equal(problem({ ...cover, start_days: '' }), 'catalogue.careThenNotAllowed');
  assert.equal(problem({ ...cover, then_days: '' }), 'catalogue.careThenWhen');
  // A mulch has one step, and what it held of a second is not saved.
  assert.equal(problem({ ...cover, kind: 'mulch', mulch_advice: 'advised' }), undefined);
  const sent = draft.careRuleDetails(row({ ...cover, kind: 'mulch', mulch_advice: 'advised' }).values, {
    cropId: 'tomato',
  });
  assert.deepEqual([sent.then_name, sent.then_days], [null, null]);
});

test('a crop that changes family sends nothing of the rules of the family it leaves', () => {
  const [own, inherited] = draft.careRuleRows([hoe, feed], tomato);
  const loaded = { details: { family_id: 'solanaceae' }, rows: [own, inherited] };
  const changedRows = [
    { ...own, values: { ...own.values, repeat_days: '14' } },
    { ...inherited, values: { ...inherited.values, repeat_days: '10' } },
  ];
  const tables = (edited) => editor.cropChanges(edited, loaded, 'tomato').map(({ key }) => key);
  assert.deepEqual(tables({ ...loaded, rows: changedRows }), ['care-feed', 'care-hoe']);
  assert.deepEqual(tables({ details: { family_id: 'cucurbitaceae' }, rows: changedRows }), ['care-feed']);
  const [, sent] = editor.cropChanges({ ...loaded, rows: changedRows }, loaded, 'tomato');
  assert.deepEqual(
    [sent.change.id, sent.change.source_id, sent.change.source_version, sent.change.details.replaces_id],
    [null, 'hoe', 1, 'hoe'],
  );
});

// The timing of a rule in words, in a language.
const noTiming = { start_days: null, repeat_days: null, end_days: null, start_month: null, end_month: null };

const words = (values, locale = 'en') => {
  const { t } = i18n.createI18n(locale);
  return timing.careTimingText({ ...noTiming, ...values }, t, locale);
};

test('the timing of a rule reads in words, and a rule without any is advice', () => {
  assert.equal(words({}), 'Advice, without dates');
  assert.equal(words({ start_days: 0 }), 'On the planting day');
  assert.equal(words({ start_days: 1, repeat_days: 2 }), '1 day after planting, every 2 days');
  assert.equal(
    words({ start_days: 21, repeat_days: 21, end_days: 90 }),
    '21 days after planting, every 21 days, until day 90',
  );
  assert.equal(words({ repeat_days: 15, start_month: 6, end_month: 8 }), 'Every 15 days · Jun–Aug');
  assert.equal(words({ start_month: 11, end_month: 11 }), 'Nov');
});

test('in Italian the timing of a rule reads in Italian words, with the months of that language', () => {
  assert.equal(
    words({ start_days: 21, repeat_days: 21, start_month: 5, end_month: 9 }, 'it'),
    '21 giorni dopo l’impianto, ogni 21 giorni · mag–set',
  );
  assert.equal(words({ start_days: 0 }, 'it'), 'Il giorno dell’impianto');
});

test('a care that comes back every day says so without the number of days, in English and in Italian', () => {
  assert.equal(words({ start_days: 1, repeat_days: 1 }), '1 day after planting, every day');
  assert.equal(words({ repeat_days: 1 }), 'Every day');
  assert.equal(words({ start_days: 1, repeat_days: 1 }, 'it'), '1 giorno dopo l’impianto, ogni giorno');
  assert.equal(words({ repeat_days: 1 }, 'it'), 'Ogni giorno');
});
