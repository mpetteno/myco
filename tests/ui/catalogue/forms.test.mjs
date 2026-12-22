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
  open,
  root,
  showCatalogueSection,
} from '../../support/ui/catalogue.mjs';

// What the status lines on screen say.
const statusText = () => [...document.querySelectorAll('[role="status"]')].map((line) => line.textContent).join(' ');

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

const listUnread = {
  todo: 'red: the list shown after Back says the catalogue could not be read again (Stage 6zg)',
};

test(
  'back on the families after a save whose read failed, the list says it was not read again',
  listUnread,
  async () => {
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
  },
);

const materialListUnread = {
  todo: 'red: the materials shown after Back say the catalogue could not be read again (Stage 6zg)',
};

test(
  'back on the materials after a save whose read failed, the list says it was not read again',
  materialListUnread,
  async () => {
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
  },
);

const archivedUnread = {
  todo: 'red: a product archived while the catalogue cannot be read again says only that (Stage 6zg)',
};

test(
  'a product archived after a save, while its list cannot be read again, says only that',
  archivedUnread,
  async () => {
    const data = fixture();
    await open(CataloguePage, { onBack() {} }, data);
    await showCatalogueSection('products');
    await click('Edit Compost tea');
    await change('ground-name', 'Compost brew');
    await click('Save entry');
    assert.match(document.body.textContent, /Catalogue saved\./);
    data.groundLoadError = true;
    await click('Archive');
    assert.match(alertText(), /Saved, but the catalogue could not be read again/);
    assert.doesNotMatch(document.querySelector('form').textContent, /Catalogue saved\./);
  },
);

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
