/*
 * The catalogue's lists as a section shows them: the administrator flag read beside each list,
 * not in it, so a failed check leaves the lists readable; one load state for every section's
 * first read, with its own words, the read's failure and Try again.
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
  fixture,
  SeasonalGuidance,
  open,
  showCatalogueSection,
  statusText,
} from '../../support/ui/catalogue.mjs';

// A gate a test opens when it chooses.
function gate() {
  let open;
  const wait = new Promise((resolve) => {
    open = resolve;
  });
  return { wait: () => wait, open: () => act(async () => open()) };
}

// Each list section, and an entry its reader may only view.
const lists = [
  ['families', 'Cucurbitaceae'],
  ['seed_mixtures', 'Cover mix'],
  ['materials', 'Straw'],
  ['products', 'Compost tea'],
];

for (const [section, entry] of lists) {
  test(`with the administrator check failing, ${section} lists its entries to view, and Try again makes them editable`, async () => {
    const data = fixture();
    data.adminCheckError = true;
    await open(CataloguePage, { onBack() {} }, data);
    await showCatalogueSection(section);
    assert.ok(button(`View ${entry}`), 'the list shows, as to a reader');
    assert.equal(button(`Edit ${entry}`), undefined);
    assert.match(alertText(), /administrator sections are hidden and the catalogue can only be viewed/);
    data.adminCheckError = false;
    await click('Try again');
    assert.ok(button(`Edit ${entry}`), 'the check answered: the list is editable');
    assert.doesNotMatch(alertText(), /administrator sections are hidden/);
  });
}

test('with the administrator check failing, a family opens to view, and the check is not read again and again', async () => {
  const data = fixture();
  data.adminCheckError = true;
  // After six checks the next one never answers, so a loop stops instead of holding the test.
  let calls = 0;
  data.adminCheckWait = () => (++calls > 6 ? new Promise(() => {}) : Promise.resolve());
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('families');
  await click('View Cucurbitaceae');
  await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
  assert.ok(calls <= 6, `checked ${calls} times: not in a loop`);
  assert.doesNotMatch(statusText(), /Loading plant catalogue…/, 'the family page stays');
  assert.ok(button('Back to catalogue'), 'the family page shows');
  assert.match(alertText(), /administrator sections are hidden/, 'the page still says why');
  const seen = calls;
  await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
  assert.equal(calls, seen, 'and not again while it is shown');
});

const checkFailed =
  'Could not check your catalogue administrator access, so the administrator sections are hidden and the catalogue can only be viewed.';

for (const press of ['Try again', 'Refresh catalogue']) {
  test(`with the administrator check failing, ${press} keeps the list, the alert and its Try again while the check is read again`, async () => {
    const data = fixture();
    data.adminCheckError = true;
    await open(CataloguePage, { onBack() {} }, data);
    await showCatalogueSection('families');
    const check = gate();
    data.adminCheckWait = check.wait;
    await click(press);
    assert.ok(button('View Cucurbitaceae'), 'the list stays');
    assert.equal(alertText(), checkFailed, 'the alert stays');
    assert.ok(button('Try again'), 'and its Try again');
    await check.open();
  });
}

test('with the administrator check failing, Refresh catalogue reads the list and says nothing failed but the check', async () => {
  const data = fixture();
  data.adminCheckError = true;
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('families');
  data.catalogue.families[0] = { ...data.catalogue.families[0], name: 'Cucurbits', version: 2 };
  await click('Refresh catalogue');
  assert.ok(button('View Cucurbits'), 'read again');
  assert.equal(alertText(), checkFailed, 'only the check is said to have failed');
});

test('with the administrator check failing, the growing calendar says why its settings are hidden, and its Refresh reads the guidance without saying it failed', async () => {
  const data = fixture();
  data.adminCheckError = true;
  await open(SeasonalGuidance, {}, data);
  await click('Annual view');
  assert.ok(button('Watermelon'));
  assert.equal(alertText(), checkFailed);
  assert.doesNotMatch(document.body.textContent, /Calendar settings/);
  await click('Refresh calendar');
  assert.ok(button('Watermelon'), 'the calendar stays');
  assert.equal(alertText(), checkFailed, 'only the check is said to have failed');
  data.adminCheckError = false;
  await click('Try again');
  assert.equal(alertText(), '');
  assert.match(document.body.textContent, /Calendar settings/, 'the check answered: the settings show');
});

test('the growing calendar waits for the administrator flag: no calendar without its settings first', async () => {
  const data = fixture();
  const flag = gate();
  data.adminCheckWait = flag.wait;
  await open(SeasonalGuidance, {}, data);
  assert.equal(button('Annual view'), undefined, 'nothing shown while the flag is read');
  await flag.open();
  assert.ok(button('Annual view'));
  assert.match(document.body.textContent, /Calendar settings/);
});

test('in Crops, a search may run from the scientific name into the family, as it did', async () => {
  const data = fixture();
  data.catalogue.crops[0] = { ...data.catalogue.crops[0], scientificName: 'Citrullus lanatus' };
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await change('catalogue-search', 'lanatus cucurbitaceae');
  assert.ok(button('Edit Watermelon'));
});

test('an administrator sees the families once the flag answered: no View before Edit', async () => {
  const data = fixture();
  const flag = gate();
  data.adminCheckWait = flag.wait;
  await open(CataloguePage, { onBack() {} }, data);
  assert.equal(button('View Cucurbitaceae'), undefined, 'nothing to view while the flag is read');
  assert.match(statusText(), /Loading plant catalogue…/);
  await flag.open();
  assert.ok(button('Edit Cucurbitaceae'));
});

// Each section's first read, the fixture flag that refuses it, and what shows once it is read.
const reads = [
  ['families', 'catalogueLoadError', 'Edit Cucurbitaceae'],
  ['seed_mixtures', 'mixtureLoadError', 'Edit Cover mix'],
  ['materials', 'mulchLoadError', 'Edit Straw'],
  ['products', 'productLoadError', 'Edit Compost tea'],
  ['plant_cultivars', 'referenceLoadError', 'Add entry'],
];

for (const [section, refusal, shown] of reads) {
  test(`in ${section}, a first read that fails says why in an alert, and Try again reads it again`, async () => {
    const data = fixture();
    data[refusal] = true;
    await open(CataloguePage, { onBack() {} }, data);
    await showCatalogueSection(section);
    assert.match(alertText(), /Could not connect\. Check your connection and try again\./);
    assert.equal(button(shown), undefined);
    data[refusal] = false;
    await click('Try again');
    assert.ok(button(shown), 'read again');
    assert.equal(alertText(), '');
  });
}

test('the products say they load products while they are read', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  const read = gate();
  data.productLoadWait = read.wait;
  await showCatalogueSection('products');
  assert.match(statusText(), /Loading products…/);
  assert.doesNotMatch(statusText(), /reference guidance/);
  await read.open();
  assert.ok(button('Edit Compost tea'));
});

test('a crop whose guidance cannot be read says why, with Try again and Back', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  data.referenceLoadError = true;
  await click('Edit Watermelon');
  assert.match(alertText(), /Could not connect\. Check your connection and try again\./);
  assert.ok(button('Back to catalogue'));
  data.referenceLoadError = false;
  await click('Try again');
  assert.equal(alertText(), '');
  assert.ok(document.querySelector('form'), 'the editor shows');
});
