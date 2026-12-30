/*
 * The catalogue as a person who may only read it meets it: each entry is text, a label and its
 * value, under the headings an administrator's form has. What is not recorded is left out, and
 * nothing looks as if it could be typed in.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  CataloguePage,
  click,
  createElement,
  fixture,
  I18nProvider,
  open,
  showCatalogueSection,
  shownAll,
} from '../../support/ui/catalogue.mjs';

// The values an entry's page shows, each by its label.
const values = () =>
  Object.fromEntries(
    shownAll('dl dt').map((term) => [term.textContent.trim(), term.nextElementSibling.textContent.trim()]),
  );

// Nothing of the page can be typed in, chosen, saved or translated.
function assertNoForm() {
  assert.equal(shownAll('input:not([type="search"]), select, textarea').length, 0, 'no fields');
  const buttons = shownAll('button').map((item) => item.getAttribute('aria-label') ?? '');
  assert.deepEqual(
    buttons.filter((name) => name.startsWith('Languages for')),
    [],
    'no language buttons',
  );
  assert.equal(button('Save'), undefined);
  assert.equal(button('Save entry'), undefined);
}

// Opens the entry `name` of `section` as a reader.
async function read(data, section, name) {
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection(section);
  await click(`View ${name}`);
}

test('a crop reads as text under the seven headings of the form', async () => {
  const data = fixture(false);
  const [crop] = data.catalogue.crops;
  Object.assign(crop, { notes: 'Rich soil.\nLots of sun.', scientificName: 'Citrullus lanatus', plantSpacingCm: 80.5 });
  await read(data, 'plants', 'Watermelon');
  assertNoForm();
  assert.deepEqual(
    shownAll('h4').map((heading) => heading.textContent),
    [
      'Details',
      'Growing calendar',
      'Rotation rules',
      'Companions',
      'Planting depths',
      'Care guidance',
      'Care after planting',
    ],
  );
  const shown = values();
  assert.equal(shown.Family, 'Cucurbitaceae');
  assert.equal(shown['Scientific name'], 'Citrullus lanatus');
  assert.equal(shown['Plant spacing (cm)'], '80.5');
  assert.equal(shown['Can be used as living mulch'], 'No');
  assert.equal(shown.Notes, 'Rich soil.\nLots of sun.');
  assert.equal(shown.Sunlight, 'Full sun');
  assert.equal(shown.Seed, '2 cm');
  assert.equal(shown.Activity, 'Direct sowing');
  assert.equal(shown['Planting method'], 'Seed');
  assert.equal(shown.Calendar, 'Italy');
  assert.equal(shown.Months, 'Apr–Jun');
});

test('what is not recorded of a crop is left out', async () => {
  await read(fixture(false), 'plants', 'Watermelon');
  const shown = values();
  for (const label of ['Scientific name', 'Notes', 'Tolerates shade', 'Crown', 'Watering notes'])
    assert.equal(label in shown, false, label);
  assert.doesNotMatch(document.body.textContent, /Unknown|\(optional\)/);
});

test('a part of a crop with nothing recorded says so', async () => {
  const data = fixture(false);
  data.references.plant_guidance = [];
  data.references.plant_calendar_entries = [];
  await read(data, 'plants', 'Watermelon');
  const part = (heading) =>
    shownAll('h4')
      .find((item) => item.textContent === heading)
      .closest('section').textContent;
  assert.match(part('Care guidance'), /Nothing recorded yet/);
  assert.match(part('Growing calendar'), /Nothing recorded yet/);
});

test('a cultivar shows what it takes from its crop, and says so', async () => {
  const data = fixture(false);
  data.catalogue.cultivars[0].rowSpacingCm = 90;
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await act(async () => document.querySelector('[data-detail-entry="cultivar"]').click());
  assertNoForm();
  const shown = values();
  assert.equal(shown['Row spacing (cm)'], '90');
  assert.match(shown['Plant spacing (cm)'], /^100\s*Inherited$/);
  assert.match(shown.Sunlight, /^Full sun\s*Inherited$/);
  assert.match(shown.Seed, /^2 cm\s*Inherited$/);
  assert.match(shown['Moon preference'], /Inherited$/);
});

test('a linked plant shows its name alone, with no buttons', async () => {
  const data = fixture(false);
  data.references.rotation_rules = [
    {
      id: 'own',
      version: 1,
      current_crop_id: 'crop',
      previous_family_id: 'family',
      relationship: 'avoid_after',
      notes: 'Same pests.',
    },
  ];
  await read(data, 'plants', 'Watermelon');
  const item = document.getElementById('rotation_rules-avoid_after-heading').parentElement.querySelector('li');
  assert.equal(item.textContent, 'Cucurbitaceae · Family');
  assert.equal(item.querySelector('button'), null);
});

test('a family reads as text', async () => {
  const data = fixture(false);
  data.catalogue.families[0].notes = 'Hungry plants.';
  await read(data, 'families', 'Cucurbitaceae');
  assertNoForm();
  assert.deepEqual(values(), {
    'Between plants in a row': '100 cm',
    'Between rows': '120 cm',
    'Note its green manure before its own crops': 'No',
    Notes: 'Hungry plants.',
  });
});

test('a mixture reads as text, each of its seeds with its share', async () => {
  const data = fixture(false);
  data.seedMixtures[0].components = [
    { cropId: 'crop', cultivarId: 'cultivar', percentage: 62.5 },
    { cropId: 'crop', cultivarId: null, percentage: 37.5 },
  ];
  await read(data, 'seed_mixtures', 'Cover mix');
  assertNoForm();
  assert.equal(shownAll('h3')[0].textContent, 'Cover mix');
  assert.deepEqual(values(), { 'Watermelon · Crimson Sweet': '62.5%', Watermelon: '37.5%' });
});

test('a material reads as text', async () => {
  const data = fixture(false);
  Object.assign(data.mulchCatalogue.types[0], {
    defaultDepthCm: 7.5,
    estimateMode: 'bulk',
    notes: 'Dry.',
    look: 'straw',
  });
  await read(data, 'materials', 'Straw');
  assertNoForm();
  const straw = values();
  assert.equal(straw['Mulch category'], 'Organic');
  assert.equal(straw.Look, 'Straw');
  assert.equal(straw['Default layer depth'], '7.5 cm');
  assert.equal(straw.Notes, 'Dry.');
});

test('a product reads as text', async () => {
  const data = fixture(false);
  Object.assign(data.productCatalogue.products[0], { notes: 'Shake well.', rate_amount: 2.5, rate_unit: 'kg' });
  await read(data, 'products', 'Compost tea');
  assertNoForm();
  assert.equal(values().Notes, 'Shake well.');
  assert.equal(values()['Label rate per square metre'], '2.5 kg');
});

test('numbers and words of an entry follow the language', async () => {
  const data = fixture(false);
  data.catalogue.crops[0].plantSpacingCm = 80.5;
  const Italian = () => createElement(I18nProvider, { locale: 'it' }, createElement(CataloguePage, { onBack() {} }));
  await open(Italian, {}, data);
  await click('Colture');
  await click('Visualizza Watermelon');
  const shown = values();
  assert.equal(shown['Distanza tra le piante (cm)'], '80,5');
  assert.equal(shown.Attività, 'Semina diretta');
  assert.equal(shown.Mesi, 'apr–giu');
});

test("a product's small rate is shown as it is", async () => {
  const data = fixture(false);
  Object.assign(data.productCatalogue.products[0], { rate_amount: 0.0001, rate_unit: 'kg' });
  await read(data, 'products', 'Compost tea');
  assert.equal(values()['Label rate per square metre'], '0.0001 kg');
});

test("a cultivar's own note without a text in the language is not replaced by its crop's", async () => {
  const data = fixture(false);
  data.references.plant_guidance[0].watering_notes = 'Crop water';
  data.references.plant_guidance.push({
    id: 'own-care',
    version: 1,
    crop_id: 'crop',
    cultivar_id: 'cultivar',
    watering_notes: 'Own water',
  });
  data.translations = {
    entries: [],
    translations: [
      {
        entity: 'plant_guidance',
        entry_id: 'own-care',
        locale: 'en',
        source_version: 1,
        version: 1,
        fields: { watering_notes: '' },
      },
    ],
  };
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await act(async () => document.querySelector('[data-detail-entry="cultivar"]').click());
  assert.equal('Watering notes' in values(), false);
});

test('two plants of a mixture with the same name are both shown', async (t) => {
  const said = t.mock.method(console, 'error', () => {});
  const data = fixture(false);
  data.catalogue.crops.push({ ...data.catalogue.crops[0], id: 'other-crop' });
  data.seedMixtures[0].components = [
    { cropId: 'crop', cultivarId: null, percentage: 60 },
    { cropId: 'other-crop', cultivarId: null, percentage: 40 },
  ];
  await read(data, 'seed_mixtures', 'Cover mix');
  assert.deepEqual(
    shownAll('dl dt').map((term) => term.textContent),
    ['Watermelon', 'Watermelon'],
  );
  assert.equal(said.mock.callCount(), 0, 'no key twice');
});

test("a mixture's page has the focus on its title", async () => {
  await read(fixture(false), 'seed_mixtures', 'Cover mix');
  assert.equal(document.activeElement.textContent, 'Cover mix');
});

test('an activity with no months says it does not apply', async () => {
  const data = fixture(false);
  data.references.calendar_windows = [];
  await read(data, 'plants', 'Watermelon');
  assert.equal(values().Months, 'Does not apply');
});
