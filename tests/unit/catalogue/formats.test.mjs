/*
 * The formats a crop or a cultivar comes in: which a planting is offered, the list a field edits,
 * what a form holds of it, and the format an area's crop keeps.
 * See docs/catalogues.md, "Formats".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const formats = await loadModule('src/domain/catalogue/formats.ts', 'formats');
const planting = await loadModule('src/domain/layout/cropSnapshot.ts', 'formats-snapshot');
const text = await loadModule('src/domain/catalogue/catalogueTranslation.ts', 'formats-text');
const editor = await loadModule('tests/support/modules/reference.ts', 'formats-editor');
const form = await loadModule('src/features/catalogue/reference/utils/referenceFormValues.ts', 'formats-form');
const inheritance = await loadModule('src/features/catalogue/plants/utils/cropInheritance.ts', 'formats-inherited');
after(cleanupModules);

const tomato = { id: 'tomato', formats: ['F1', 'Standard'] };
const marzano = { id: 'marzano', cropId: 'tomato', formats: ['Grafted'] };
const cuore = { id: 'cuore', cropId: 'tomato', formats: [] };
const catalogue = { families: [], rules: [], crops: [tomato, { id: 'leek' }], cultivars: [marzano, cuore] };

test('a cultivar offers its own formats, and its crop’s when it lists none', () => {
  assert.deepEqual(formats.offeredFormats(tomato), ['F1', 'Standard']);
  assert.deepEqual(formats.offeredFormats(tomato, marzano), ['Grafted']);
  assert.deepEqual(formats.offeredFormats(tomato, cuore), ['F1', 'Standard']);
  assert.deepEqual(formats.offeredFormats(undefined), []);
  assert.deepEqual(formats.offeredFormats({ id: 'leek' }, {}), []);
});

test('the formats in use are each listed once, as first written', () => {
  const used = formats.usedFormats({
    ...catalogue,
    crops: [tomato, { id: 'pepper', formats: ['f1', 'Bio'] }],
  });
  assert.deepEqual(used, ['f1', 'Standard', 'Bio', 'Grafted']);
});

test('a list takes a new format trimmed, and neither one it has nor one too many', () => {
  assert.deepEqual(formats.withFormatAdded(['F1'], '  Standard '), ['F1', 'Standard']);
  const list = ['F1'];
  for (const refused of ['', '   ', 'f1', ' F1 ', 'x'.repeat(101)])
    assert.equal(formats.withFormatAdded(list, refused), list, JSON.stringify(refused));
  const full = Array.from({ length: formats.MAX_FORMATS }, (_, index) => `Format ${index}`);
  assert.equal(formats.withFormatAdded(full, 'One more'), full);
});

test('a list is valid up to its limits and with no format twice', () => {
  assert.equal(formats.validateFormats([]), null);
  assert.equal(formats.validateFormats(['F1', 'Standard']), null);
  for (const list of [['F1', 'f1 '], [''], ['x'.repeat(101)], Array.from({ length: 21 }, (_, index) => `${index}`)])
    assert.deepEqual(formats.validateFormats(list), { key: 'catalogue.invalidFormats' }, JSON.stringify(list));
});

test('a form holds a list one format on each line', () => {
  assert.equal(formats.formatsText(['F1', 'Standard']), 'F1\nStandard');
  assert.deepEqual(formats.textFormats('F1\n\n  Standard \n'), ['F1', 'Standard']);
  assert.deepEqual(formats.textFormats(''), []);
});

test('an area’s crop keeps a format without becoming another crop', () => {
  const crop = { ...snapshot, cultivarId: 'marzano', cultivarName: 'San Marzano', cultivarVersion: 1 };
  const grafted = planting.withFormat(crop, 'Grafted');
  assert.deepEqual(grafted, { ...crop, format: 'Grafted' });
  assert.equal(planting.cropSelectionKey(grafted), planting.cropSelectionKey(crop));
  assert.deepEqual(planting.withFormat(grafted, undefined), crop);
  assert.ok(planting.validCropSnapshot(grafted));
  for (const format of ['', '  ', 7, null, 'x'.repeat(101)])
    assert.equal(planting.validCropSnapshot({ ...crop, format }), false, JSON.stringify(format));
});

test('the formats of a crop choice come from the catalogue as it is now', () => {
  assert.deepEqual(planting.cropFormats({ id: 'tomato' }, catalogue), ['F1', 'Standard']);
  assert.deepEqual(planting.cropFormats({ id: 'tomato', cultivarId: 'marzano' }, catalogue), ['Grafted']);
  assert.deepEqual(planting.cropFormats({ id: 'tomato', cultivarId: 'cuore' }, catalogue), ['F1', 'Standard']);
  assert.deepEqual(planting.cropFormats({ id: 'leek' }, catalogue), []);
  assert.deepEqual(planting.cropFormats({ id: 'gone' }, catalogue), []);
});

test('one area’s planting is named with its format, a crop counted across areas without it', () => {
  const display = text.catalogueText(text.emptyTranslations, 'en');
  const crop = { ...snapshot, name: 'Tomato', cultivarId: 'm', cultivarName: 'San Marzano', cultivarVersion: 1 };
  const f1 = { ...crop, format: 'F1' };
  assert.equal(display.planting(f1), 'Tomato · San Marzano (F1)');
  assert.equal(display.planting(crop), 'Tomato · San Marzano');
  assert.equal(display.crop(f1), 'Tomato · San Marzano');
  assert.equal(display.sowing({ kind: 'crop', crop: f1 }), 'Tomato · San Marzano (F1)');
  assert.equal(display.seed({ kind: 'crop', crop: f1 }), 'Tomato · San Marzano');
});

const noTables = {
  plant_guidance: [],
  plant_depths: [],
  rotation_rules: [],
  care_rules: [],
  calendar_profiles: [],
  calendar_coverage: [],
  plant_calendar_entries: [],
  calendar_windows: [],
  mulch_categories: [],
};

const entry = { name: 'Entry', notes: '', version: 1, plantSpacingCm: null, rowSpacingCm: null };

const edited = {
  families: [],
  rules: [],
  crops: [{ ...entry, id: 'crop', familyId: 'family', borderDistanceCm: 15, formats: ['F1', 'Standard'] }],
  cultivars: [{ ...entry, id: 'variety', cropId: 'crop', borderDistanceCm: null, livingMulchEnabled: null }],
};

test('the crop editor holds the formats as lines and saves them as a list', () => {
  const draft = editor.createCropDraft(noTables, edited, 'crop');
  assert.equal(draft.details.formats, 'F1\nStandard');
  assert.deepEqual(editor.cropDetailsPayload(draft).formats, ['F1', 'Standard']);
  const changed = { ...draft, details: { ...draft.details, formats: 'F1\nStandard\nGrafted' } };
  assert.ok(editor.draftChanged(changed, draft));
  assert.deepEqual(editor.cropDetailsPayload(changed).formats, ['F1', 'Standard', 'Grafted']);
  // A cultivar with no formats saves an empty list, which takes its crop's.
  const variety = editor.createCropDraft(noTables, edited, 'crop', 'variety');
  assert.equal(variety.details.formats, '');
  assert.deepEqual(editor.cropDetailsPayload(variety).formats, []);
});

test('a cultivar’s empty formats are inherited from its crop, a crop’s from nothing', () => {
  const crop = { formats: ['F1', 'Standard'] };
  assert.deepEqual(inheritance.inheritedDetail({ cultivarId: 'variety', crop, family: undefined }, 'formats'), [
    'F1',
    'Standard',
  ]);
  assert.equal(inheritance.inheritedDetail({ cultivarId: undefined, crop, family: undefined }, 'formats'), undefined);
});

test('the form of a new cultivar holds the formats as lines and saves them as a list', () => {
  const { fields } = editor.referenceSections.plant_cultivars;
  const field = fields.find((item) => item.key === 'formats');
  assert.equal(field.type, 'list');
  assert.equal(form.initialFormValues([field], undefined).formats, '');
  assert.equal(form.initialFormValues([field], { id: 'c', version: 1, formats: ['F1', 'Bio'] }).formats, 'F1\nBio');
  assert.deepEqual(form.referencePayload([field], { formats: ' F1 \nBio\n' }), { formats: ['F1', 'Bio'] });
  assert.deepEqual(form.referencePayload([field], { formats: '' }), { formats: [] });
});
