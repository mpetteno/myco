/*
 * Browsing the catalogue page: the section shown follows the plant page opened, Back goes through
 * the pages opened one from another, a section always opens on its list, and the crops and the
 * cultivars are narrowed by family and by crop.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  CataloguePage,
  change,
  click,
  currentSection,
  entryBack,
  entryTitle,
  goBack,
  navigationFixture,
  open,
  showCatalogueSection,
  shownAll,
} from '../../support/ui/catalogue.mjs';
import { emulatePhone } from '../../support/ui/dom.mjs';

// The names of the rows of the list shown, and what each says it belongs to.
const rows = () =>
  shownAll('.catalogue-entry-row').map((row) =>
    [row.querySelector('h3').textContent, row.querySelector('p')?.textContent].filter(Boolean).join(' / '),
  );

// What a filter offers, and what it has chosen.
const choices = (id) => [...document.getElementById(id).options].map((option) => option.textContent);
const chosen = (id) => document.getElementById(id).value;

// Presses a section in the row of the group shown: `showCatalogueSection` goes through the group, which shows its first section.
async function pressSection(label) {
  const section = shownAll('[aria-label="Catalogue sections"] button').find((item) => item.textContent === label);
  assert.ok(section, 'Missing section ' + label);
  await act(async () => section.click());
}

// Two families with crops and one without; Watermelon has two cultivars.
function browsingFixture(admin = false) {
  const data = navigationFixture(admin);
  data.catalogue.families.push({ ...data.catalogue.families[0], id: 'family-empty', name: 'Apiaceae' });
  return data;
}

test('Back goes through the entries opened one from another, then to the list they started from', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 120;
  button('View Cucurbitaceae').focus();
  await click('View Cucurbitaceae');
  assert.equal(entryBack().textContent, 'List of families');
  assert.equal(button('List of crops'), undefined);
  await click('Open crop Watermelon');
  assert.equal(entryBack().textContent, 'Back to Cucurbitaceae');
  await click('Open cultivar Crimson Sweet');
  assert.equal(entryBack().textContent, 'Back to Watermelon');
  // Next shows another cultivar in the place of this one: Back still leads to the crop.
  await click('Next');
  assert.equal(entryTitle(), 'Sugar Baby');
  assert.equal(entryBack().textContent, 'Back to Watermelon');
  await goBack();
  assert.equal(entryTitle(), 'Watermelon');
  assert.equal(currentSection(), 'Crops');
  await goBack();
  assert.equal(entryTitle(), 'Cucurbitaceae');
  assert.equal(currentSection(), 'Families');
  await goBack();
  assert.equal(entryBack(), null);
  assert.equal(currentSection(), 'Families');
  assert.equal(scroller.scrollTop, 120);
  assert.ok(document.activeElement === button('View Cucurbitaceae'), 'the focus returns to the family opened');
});

test('while Back leads to another entry, a button shows the list of the section, and nothing stays open behind it', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await click('View Cucurbitaceae');
  await click('Open crop Watermelon');
  assert.equal(shownAll('[data-catalogue-back] button').length, 2);
  await click('List of crops');
  assert.equal(currentSection(), 'Crops');
  assert.equal(entryBack(), null);
  assert.deepEqual(rows(), ['Melon / Cucurbitaceae', 'Tomato / Solanaceae', 'Watermelon / Cucurbitaceae']);
  await showCatalogueSection('families');
  assert.equal(entryBack(), null, 'the family the browsing started from is closed too');
  assert.ok(button('View Cucurbitaceae'));
});

test('a section opens on its list, from the section shown and from another, and keeps where its list was', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await showCatalogueSection('plants');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 210;
  await click('View Melon');
  // The section shown, pressed again.
  await pressSection('Crops');
  assert.equal(currentSection(), 'Crops');
  assert.equal(entryBack(), null);
  assert.ok(button('View Melon'));
  assert.equal(scroller.scrollTop, 210);
  // Another section, then this one again.
  await click('View Melon');
  await showCatalogueSection('families');
  assert.equal(entryBack(), null);
  assert.equal(scroller.scrollTop, 0);
  await showCatalogueSection('plants');
  assert.equal(entryBack(), null);
  assert.ok(button('View Melon'));
  assert.equal(scroller.scrollTop, 210);
});

test('a section pressed with typed changes asks first, and Stay keeps the entry open', async () => {
  const data = browsingFixture(true);
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit Melon');
  await change('details-name', 'Changed');
  await showCatalogueSection('families');
  await click('Stay');
  assert.equal(currentSection(), 'Crops');
  assert.equal(document.getElementById('details-name').value, 'Changed');
  // The section shown asks the same.
  await pressSection('Crops');
  await click('Discard and leave');
  assert.equal(entryBack(), null);
  assert.ok(button('Edit Melon'));
  assert.equal(data.writes.length, 0);
});

test('a mixture, a material and a product return to their list by Back and by their section', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture(true));
  const scroller = document.querySelector('[data-page-scroll]');
  for (const [section, edit, back] of [
    ['seed_mixtures', 'Edit Cover mix', 'List of seed mixtures'],
    ['materials', 'Edit Straw', 'List of mulch materials'],
    ['products', 'Edit Compost tea', 'List of products'],
  ]) {
    await showCatalogueSection(section);
    await click(edit);
    assert.equal(entryBack().textContent, back);
    assert.equal(shownAll('[data-catalogue-back] button').length, 1);
    await goBack();
    assert.equal(entryBack(), null, `${section}: Back shows the list`);
    await click(edit);
    await pressSection(currentSection());
    assert.equal(entryBack(), null, `${section}: its section shows the list`);
    assert.ok(button(edit));
  }
  // Left for another section with a material open, the materials are on their list where it was.
  await showCatalogueSection('materials');
  scroller.scrollTop = 180;
  button('Edit Straw').focus();
  await click('Edit Straw');
  await showCatalogueSection('families');
  assert.equal(scroller.scrollTop, 0);
  await showCatalogueSection('materials');
  assert.equal(entryBack(), null);
  assert.equal(scroller.scrollTop, 180);
});

test('on a phone the sections stay offered while an entry is open, under them its Back, and the arrow of the header leaves', async () => {
  const restore = emulatePhone();
  try {
    let returns = 0;
    await open(CataloguePage, { onBack: () => returns++ }, browsingFixture());
    await click('View Cucurbitaceae');
    await click('Open crop Watermelon');
    const sections = document.querySelector('select[aria-label="Catalogue sections"]');
    assert.equal(sections.value, 'plants', 'the section follows the entry');
    assert.equal(entryBack().textContent, 'Back to Cucurbitaceae');
    assert.ok(button('List of crops'), 'the section chosen again cannot be chosen: the button shows its list');
    assert.ok(
      sections.compareDocumentPosition(entryBack()) & window.Node.DOCUMENT_POSITION_FOLLOWING,
      'Back is under the sections',
    );
    await goBack();
    assert.equal(document.querySelector('select[aria-label="Catalogue sections"]').value, 'families');
    assert.equal(entryTitle(), 'Cucurbitaceae');
    assert.equal(returns, 0);
    await click('Back to gardens');
    assert.equal(returns, 1);
  } finally {
    restore();
  }
});

test('the crops are narrowed by a family that has crops, together with the search, and the entries beside one follow', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await showCatalogueSection('plants');
  assert.deepEqual(choices('catalogue-search-filter'), ['All families', 'Cucurbitaceae', 'Solanaceae']);
  assert.deepEqual(rows(), ['Melon / Cucurbitaceae', 'Tomato / Solanaceae', 'Watermelon / Cucurbitaceae']);
  await change('catalogue-search-filter', 'family-other');
  assert.deepEqual(rows(), ['Tomato / Solanaceae']);
  await change('catalogue-search-filter', 'family');
  assert.deepEqual(rows(), ['Melon / Cucurbitaceae', 'Watermelon / Cucurbitaceae']);
  await change('catalogue-search', 'water');
  assert.deepEqual(rows(), ['Watermelon / Cucurbitaceae']);
  await change('catalogue-search', '');
  await click('View Melon');
  assert.equal(button('Previous').disabled, true);
  await click('Next');
  assert.equal(entryTitle(), 'Watermelon');
  assert.equal(button('Next').disabled, true, 'Tomato is not of the family chosen');
  // The filter is kept behind an entry and behind another section.
  await goBack();
  assert.equal(chosen('catalogue-search-filter'), 'family');
  await showCatalogueSection('families');
  await showCatalogueSection('plants');
  assert.equal(chosen('catalogue-search-filter'), 'family');
  assert.deepEqual(rows(), ['Melon / Cucurbitaceae', 'Watermelon / Cucurbitaceae']);
  await change('catalogue-search-filter', '');
  assert.equal(rows().length, 3);
});

test('the cultivars are narrowed by a crop that has cultivars, and each says its crop', async () => {
  const data = browsingFixture();
  data.catalogue.cultivars.push({ ...data.catalogue.cultivars[0], id: 'cherry', name: 'Cherry', cropId: 'tomato' });
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  assert.deepEqual(choices('reference-search-filter'), ['All crops', 'Tomato', 'Watermelon']);
  assert.deepEqual(rows(), ['Cherry / Tomato', 'Crimson Sweet / Watermelon', 'Sugar Baby / Watermelon']);
  await change('reference-search-filter', 'crop');
  assert.deepEqual(rows(), ['Crimson Sweet / Watermelon', 'Sugar Baby / Watermelon']);
  await change('reference-search', 'sugar');
  assert.deepEqual(rows(), ['Sugar Baby / Watermelon']);
  await change('reference-search-filter', 'tomato');
  assert.deepEqual(rows(), []);
});

test("a family's page shows its crops in their list, and a crop's page its cultivars, narrowed and without the search left there", async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await showCatalogueSection('plants');
  await change('catalogue-search', 'melon');
  await showCatalogueSection('families');
  await click('View Apiaceae');
  assert.equal(button('Show in the crops list'), undefined, 'a family without crops has nothing to show');
  await goBack();
  await click('View Solanaceae');
  await click('Show in the crops list');
  assert.equal(currentSection(), 'Crops');
  assert.equal(entryBack(), null);
  assert.equal(chosen('catalogue-search-filter'), 'family-other');
  assert.equal(document.getElementById('catalogue-search').value, '');
  assert.deepEqual(rows(), ['Tomato / Solanaceae']);
  await click('View Tomato');
  assert.equal(button('Show in the cultivars list'), undefined, 'a crop without cultivars has nothing to show');
  await showCatalogueSection('plants');
  await change('catalogue-search-filter', '');
  await click('View Watermelon');
  await click('Show in the cultivars list');
  assert.equal(currentSection(), 'Cultivars');
  assert.equal(entryBack(), null);
  assert.equal(chosen('reference-search-filter'), 'crop');
  assert.deepEqual(rows(), ['Crimson Sweet / Watermelon', 'Sugar Baby / Watermelon']);
});
