/*
 * The catalogue's forms after a save that may not have answered: a second press after a lost
 * answer saves the new entry once, a save whose catalogue cannot be read again leaves the form
 * saved, a removal whose read fails says the entry is gone, and a refused field's message is
 * worded in the language shown.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  alertText,
  button,
  CataloguePage,
  change,
  click,
  createElement,
  fixture,
  I18nProvider,
  navigationFixture,
  open,
  root,
  showCatalogueSection,
  statusText,
} from '../../support/ui/catalogue.mjs';

// Chooses the photo `name` in the form shown.
async function choosePhoto(name) {
  const input = [...document.querySelectorAll('input[type="file"]:not([capture])')].find(
    (item) => !item.closest('section[hidden]'),
  );
  assert.ok(input, 'a photo field');
  await act(async () => {
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File([name], `${name}.png`, { type: 'image/png' })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

// The catalogue page in the language `locale`, as the app shows it after a switch.
const InLanguage = ({ locale, ...props }) =>
  createElement(I18nProvider, { locale }, createElement(CataloguePage, props));

test('a family saved again after a lost answer is the one family, saved', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  globalThis.__fixture.losing('saveCatalogueEntry');
  await showCatalogueSection('families');
  await click('Add family');
  await change('catalogue-entry-name', 'Brassicaceae');
  await click('Save entry');
  assert.match(alertText(), /Could not connect/);
  await click('Save entry');
  assert.equal(alertText(), '');
  assert.match(document.body.textContent, /Catalogue saved\./);
  assert.deepEqual(
    data.catalogue.families.map((family) => family.name),
    ['Brassicaceae', 'Cucurbitaceae'],
  );
});

test('a mulch material saved again after a lost answer is the one material, saved', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  globalThis.__fixture.losing('saveCatalogueEntry');
  await showCatalogueSection('materials');
  await click('Add mulch type');
  await change('mulch-type-name', 'Bark');
  await click('Save mulch type');
  assert.match(alertText(), /Could not connect/);
  await click('Save mulch type');
  assert.equal(alertText(), '');
  assert.deepEqual(
    data.mulchCatalogue.types.map((type) => type.name),
    ['Bark', 'Straw'],
  );
});

test('a seed mixture saved again after a lost answer is the one mixture, saved', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  globalThis.__fixture.losing('saveCatalogueEntry');
  await showCatalogueSection('seed_mixtures');
  await click('Add seed mixture');
  await change('mixture-name', 'Summer mix');
  await click('Save entry');
  assert.match(alertText(), /Could not connect/);
  await click('Save entry');
  assert.equal(alertText(), '');
  assert.deepEqual(
    data.seedMixtures.map((mixture) => mixture.name),
    ['Cover mix', 'Summer mix'],
  );
});

test('a family saved while the catalogue cannot be read again is saved: Back asks nothing', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('families');
  await click('Edit Cucurbitaceae');
  await change('catalogue-entry-name', 'Cucurbits');
  data.catalogueLoadError = true;
  await click('Save entry');
  assert.equal(data.writes.length, 1);
  assert.match(alertText(), /Saved, but the catalogue could not be read again/);
  assert.doesNotMatch(alertText(), /Refresh before saving again/);
  await click('Back to catalogue');
  assert.equal(document.querySelector('dialog'), null, 'no leave prompt');
  assert.equal(document.querySelector('form'), null, 'the form is closed');
});

test('a mulch material saved while its list cannot be read again is saved: Back asks nothing', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('materials');
  await click('Edit Straw');
  await change('mulch-type-name', 'Barley straw');
  data.mulchLoadError = true;
  await click('Save mulch type');
  assert.equal(data.writes.length, 1);
  assert.match(alertText(), /Saved, but the catalogue could not be read again/);
  await click('Back to catalogue');
  assert.equal(document.querySelector('dialog'), null, 'no leave prompt');
});

test('a mixture saved while the mixtures cannot be read again stays open, and the next save names its version', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('seed_mixtures');
  await click('Edit');
  data.afterMixtureSave = () => {
    data.mixtureLoadError = true;
  };
  await change('mixture-notes', 'First save');
  await click('Save entry');
  assert.match(alertText(), /Saved, but the catalogue could not be read again/);
  assert.equal(button('Refresh saved entry'), undefined);
  assert.equal(button('Save entry').disabled, false);
  await change('mixture-notes', 'Second save');
  await click('Save entry');
  assert.deepEqual(
    data.writes.map((write) => write.current.version),
    [3, 4],
    'the second save names the version the first one made',
  );
});

test('a mixture removed while the mixtures cannot be read again: the dialog closes and says it was removed', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('seed_mixtures');
  await click('Remove Cover mix');
  data.mixtureLoadError = true;
  await click('Remove from catalogue');
  assert.equal(data.removals.length, 1);
  assert.equal(document.querySelector('dialog'), null, 'the dialog is closed');
  assert.match(document.body.textContent, /Removed, but the catalogue could not be read again/);
  assert.doesNotMatch(document.body.textContent, /Saved successfully/);
});

test('back on the families after a save whose read failed, the list says it was not read again', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('families');
  await click('Add family');
  await change('catalogue-entry-name', 'Brassicaceae');
  data.catalogueLoadError = true;
  await click('Save entry');
  await click('Back to catalogue');
  const status = statusText();
  assert.match(status, /Saved, but the catalogue could not be read again/);
  assert.doesNotMatch(status, /Catalogue saved\./);
});

test('back on the materials after a save whose read failed, the list says it was not read again', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('materials');
  await click('Edit Straw');
  await change('mulch-type-name', 'Barley straw');
  data.mulchLoadError = true;
  await click('Save mulch type');
  await click('Back to catalogue');
  const status = statusText();
  assert.match(status, /Saved, but the catalogue could not be read again/);
  assert.doesNotMatch(status, /Mulch type saved\./);
});

test('a product archived after a save, while its list cannot be read again, says only that', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('products');
  await click('Edit Compost tea');
  await change('ground-name', 'Compost brew');
  await click('Save entry');
  assert.match(document.body.textContent, /Catalogue saved\./);
  data.productLoadError = true;
  await click('Archive');
  assert.match(alertText(), /Saved, but the catalogue could not be read again/);
  assert.doesNotMatch(document.querySelector('form').textContent, /Catalogue saved\./);
});

test('a new family corrected after a lost answer is the one family, under the corrected name', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  globalThis.__fixture.losing('saveCatalogueEntry');
  await showCatalogueSection('families');
  await click('Add family');
  await change('catalogue-entry-name', 'Brasicaceae');
  await click('Save entry');
  assert.match(alertText(), /Could not connect/);
  await change('catalogue-entry-name', 'Brassicaceae');
  await click('Save entry');
  assert.equal(alertText(), '');
  assert.deepEqual(
    data.catalogue.families.map((family) => family.name),
    ['Brassicaceae', 'Cucurbitaceae'],
  );
});

test('a new mulch material changed after a lost answer is the one material, with the change', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  globalThis.__fixture.losing('saveCatalogueEntry');
  await showCatalogueSection('materials');
  await click('Add mulch type');
  await change('mulch-type-name', 'Bark');
  await click('Save mulch type');
  assert.match(alertText(), /Could not connect/);
  await change('mulch-type-notes', 'Coarse');
  await click('Save mulch type');
  assert.equal(alertText(), '');
  assert.deepEqual(
    data.mulchCatalogue.types.map((type) => [type.name, type.notes]),
    [
      ['Bark', 'Coarse'],
      ['Straw', ''],
    ],
  );
});

test("a new product's photo changed after a lost answer is the photo it keeps", async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('products');
  await click('Add product');
  await change('ground-name', 'New product');
  await change('ground-category', 'products-organic');
  await choosePhoto('first');
  globalThis.__fixture.losing('saveCatalogueEntry');
  await click('Save entry');
  assert.match(alertText(), /Could not connect/);
  await choosePhoto('second');
  await click('Save entry');
  assert.equal(alertText(), '');
  const stored = data.productCatalogue.products.filter((product) => product.name === 'New product');
  assert.deepEqual(
    stored.map((product) => product.photo_path),
    [data.writes.at(-1).details.photo_path],
  );
});

test('a new mulch category corrected after a lost answer is the one category, under the corrected name', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  globalThis.__fixture.losing('saveCatalogueEntry');
  await showCatalogueSection('mulch_categories');
  await click('Add entry');
  await change('reference-name', 'Bark mulch');
  await change('reference-code', 'synthetic');
  await click('Save entry');
  assert.match(alertText(), /Could not connect/);
  await change('reference-name', 'Bark mulches');
  await click('Save entry');
  assert.equal(alertText(), '');
  assert.deepEqual(
    data.references.mulch_categories.map((category) => category.name),
    ['Organic', 'Bark mulches'],
  );
});

test('a material added in a new form, after the one a lost answer wrote was renamed, is a new material', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  globalThis.__fixture.losing('saveCatalogueEntry');
  await showCatalogueSection('materials');
  await click('Add mulch type');
  await change('mulch-type-name', 'Bark');
  await click('Save mulch type');
  await click('Back to catalogue');
  await click('Discard and leave');
  await click('Refresh catalogue');
  await click('Edit Bark');
  await change('mulch-type-name', 'Pine bark');
  await click('Save mulch type');
  await click('Back to catalogue');
  await click('Add mulch type');
  await change('mulch-type-name', 'Bark');
  await click('Save mulch type');
  assert.equal(alertText(), '');
  assert.deepEqual(
    data.mulchCatalogue.types.map((type) => `${type.name}@${type.version}`),
    ['Bark@1', 'Pine bark@2', 'Straw@1'],
  );
});

test('a family saved on its page while the catalogue cannot be read again shows as saved, there and back', async () => {
  const data = navigationFixture(true);
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('families');
  await click('Edit Cucurbitaceae');
  await change('catalogue-entry-name', 'Cucurbits');
  data.catalogueLoadError = true;
  await click('Save entry');
  assert.match(alertText(), /Saved, but the catalogue could not be read again/);
  assert.equal(document.querySelector('h3').textContent, 'Cucurbits');
  await click('Next');
  await click('Previous');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Cucurbits');
  await change('catalogue-entry-notes', 'Melons');
  data.catalogueLoadError = false;
  await click('Save entry');
  assert.deepEqual(
    data.writes.map((write) => write.current?.version),
    [1, 2],
    'the second save starts from the version the first made',
  );
});

test('a product archived after a failed save does not bring the failure back on the next change', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('products');
  await click('Edit Compost tea');
  data.saveError = '42501';
  await click('Save entry');
  assert.match(alertText(), /Only catalogue administrators/);
  data.saveError = null;
  await click('Archive');
  assert.equal(alertText(), '');
  await change('ground-name', 'Compost brew');
  assert.equal(alertText(), '');
});

for (const [section, work] of [
  [
    'a mixture removed',
    async (data) => {
      await showCatalogueSection('seed_mixtures');
      await click('Remove Cover mix');
      data.mixtureLoadError = true;
      await click('Remove from catalogue');
      return () => (data.mixtureLoadError = false);
    },
  ],
  [
    'a family added',
    async (data) => {
      await showCatalogueSection('families');
      await click('Add family');
      await change('catalogue-entry-name', 'Brassicaceae');
      data.catalogueLoadError = true;
      await click('Save entry');
      await click('Back to catalogue');
      return () => (data.catalogueLoadError = false);
    },
  ],
  [
    'a mulch category removed',
    async (data) => {
      await showCatalogueSection('mulch_categories');
      await click('Remove Organic');
      data.referenceLoadError = true;
      await click('Remove from catalogue');
      return () => (data.referenceLoadError = false);
    },
  ],
  [
    'a product category removed',
    async (data) => {
      await showCatalogueSection('products');
      await click('Configure product categories');
      await click('Remove Organic');
      data.productLoadError = true;
      await click('Remove from catalogue');
      return () => (data.productLoadError = false);
    },
  ],
  [
    'a crop removed',
    async (data) => {
      await showCatalogueSection('plants');
      await click('Remove Watermelon');
      data.catalogueLoadError = true;
      await click('Remove from catalogue');
      return () => (data.catalogueLoadError = false);
    },
  ],
])
  test(`after ${section} while the catalogue cannot be read again, a Refresh that reads takes the words away`, async () => {
    const data = fixture();
    await open(CataloguePage, { onBack() {} }, data);
    const readable = await work(data);
    assert.match(statusText(), /could not be read again/);
    readable();
    await click('Refresh catalogue');
    assert.doesNotMatch(statusText(), /could not be read again/);
  });

test("a refused field's message follows a language switch", async () => {
  const data = fixture();
  await open(InLanguage, { locale: 'en', onBack() {} }, data);
  await showCatalogueSection('materials');
  await click('Add mulch type');
  await change('mulch-type-name', 'Bark');
  await change('mulch-default-depth', '0');
  await click('Save mulch type');
  assert.match(alertText(), /Enter a positive layer depth in centimetres\./);
  await act(async () => root.render(createElement(InLanguage, { locale: 'it', onBack() {} })));
  assert.match(alertText(), /Inserisci uno spessore positivo in centimetri\./);
  assert.equal(data.writes.length, 0);
});

// The fields marked wrong in the form shown, with the reason under each.
const refusedFields = () =>
  [...document.querySelectorAll('form [aria-invalid="true"]')].map((field) => [
    field.id,
    document.getElementById(`${field.id}-error`).textContent,
  ]);

const submitForm = (id) => act(async () => document.getElementById(id).form.requestSubmit());

test(
  'a catalogue form names what is missing at each field, in the language shown',
  { todo: 'red: the browser stops it with its own bubble' },
  async () => {
    const data = fixture();
    await open(InLanguage, { locale: 'en', onBack() {} }, data);
    const forms = [
      ['materials', 'Add mulch type', 'mulch-type-name', ['mulch-type-name']],
      ['products', 'Add product', 'ground-name', ['ground-name', 'ground-category']],
      ['seed_mixtures', 'Add seed mixture', 'mixture-name', ['mixture-name']],
      ['families', 'Add family', 'catalogue-entry-name', ['catalogue-entry-name']],
    ];
    for (const [section, add, field, wrong] of forms) {
      await showCatalogueSection(section);
      await click(add);
      await submitForm(field);
      const ids = refusedFields();
      assert.deepEqual(
        ids.map(([id]) => id.replace(/^.*-(?=mulch-type|ground|mixture-name|catalogue-entry)/, '')),
        wrong,
      );
      assert.equal(ids[0][1], 'Fill in this field.');
      assert.equal(document.activeElement.id, ids[0][0]);
      assert.equal(document.getElementById(field).form.noValidate, true);
      await change(field, 'Name');
      assert.equal(
        refusedFields().some(([id]) => id === ids[0][0]),
        false,
        'the reason goes with the mistake',
      );
      await change(field, '');
      await click('Back to catalogue');
    }
    await click('Add family');
    await submitForm('catalogue-entry-name');
    await act(async () => root.render(createElement(InLanguage, { locale: 'it', onBack() {} })));
    assert.equal(refusedFields()[0][1], 'Compila questo campo.');
    assert.deepEqual(data.writes ?? [], []);
  },
);

test(
  'a number out of its range says the range',
  { todo: 'red: the browser stops it with its own bubble' },
  async () => {
    await open(CataloguePage, { onBack() {} }, fixture());
    await showCatalogueSection('seed_mixtures');
    await click('Add seed mixture');
    await change('mixture-name', 'Green');
    await change('mixture-percentage-0', '120');
    await submitForm('mixture-name');
    assert.deepEqual(refusedFields(), [['mixture-percentage-0', 'Enter at most 100.']]);
  },
);
