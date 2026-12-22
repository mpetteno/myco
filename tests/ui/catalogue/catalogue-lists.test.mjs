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
  click,
  fixture,
  open,
  showCatalogueSection,
} from '../../support/ui/catalogue.mjs';

// What the status lines on screen say.
const statusText = () => [...document.querySelectorAll('[role="status"]')].map((line) => line.textContent).join(' ');

// Shows a section of the catalogue page: Products has a button of its own.
async function showSection(section) {
  if (section === 'products') await click('Products');
  else await showCatalogueSection(section);
}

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
    await showSection(section);
    assert.ok(button(`View ${entry}`), 'the list shows, as to a reader');
    assert.equal(button(`Edit ${entry}`), undefined);
    assert.match(alertText(), /administrator sections are hidden and the catalogue can only be viewed/);
    data.adminCheckError = false;
    await click('Try again');
    assert.ok(button(`Edit ${entry}`), 'the check answered: the list is editable');
    assert.doesNotMatch(alertText(), /administrator sections are hidden/);
  });
}

const failedCheckOpens = { todo: 'red: a failed check keeps the opened entry and is not read in a loop (Stage 6zk)' };

test(
  'with the administrator check failing, a family opens to view, and the check is not read again and again',
  failedCheckOpens,
  async () => {
    const data = fixture();
    data.adminCheckError = true;
    // After six checks the next one never answers, so a loop stops instead of holding the test.
    let calls = 0;
    data.adminCheckWait = () => (++calls > 6 ? new Promise(() => {}) : Promise.resolve());
    await open(CataloguePage, { onBack() {} }, data);
    await showSection('families');
    await click('View Cucurbitaceae');
    await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
    assert.ok(calls <= 6, `checked ${calls} times: not in a loop`);
    assert.doesNotMatch(statusText(), /Loading plant catalogue…/, 'the family page stays');
    assert.ok(button('Back to catalogue'), 'the family page shows');
    assert.match(alertText(), /administrator sections are hidden/, 'the page still says why');
    const seen = calls;
    await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
    assert.equal(calls, seen, 'and not again while it is shown');
  },
);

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
  ['products', 'groundLoadError', 'Edit Compost tea'],
  ['plant_cultivars', 'referenceLoadError', 'Add entry'],
];

for (const [section, refusal, shown] of reads) {
  test(`in ${section}, a first read that fails says why in an alert, and Try again reads it again`, async () => {
    const data = fixture();
    data[refusal] = true;
    await open(CataloguePage, { onBack() {} }, data);
    await showSection(section);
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
  data.groundLoadWait = read.wait;
  await showSection('products');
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
