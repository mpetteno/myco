/*
 * Browsing the catalogue page: the section shown follows the plant page opened, Back goes through
 * the pages opened one from another, a section always opens on its list, and the crops and the
 * cultivars are narrowed by family and by crop.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  backLineButtons,
  button,
  CataloguePage,
  change,
  click,
  createElement,
  currentSection,
  entryBack,
  entryTitle,
  goBack,
  I18nProvider,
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

// The cultivar Crimson Sweet reached from its family: the family from its list, the crop from the family's page, the cultivar from the crop's.
async function openCultivarFromFamily() {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await click('View Cucurbitaceae');
  await click('Open crop Watermelon');
  await click('Open cultivar Crimson Sweet');
}

test('the Back of an entry names the list of its section, or the entry it was opened from', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await click('View Cucurbitaceae');
  assert.equal(entryBack().textContent, 'List of families');
  assert.equal(button('List of crops'), undefined);
  await click('Open crop Watermelon');
  assert.equal(entryBack().textContent, 'Back to Cucurbitaceae');
  await click('Open cultivar Crimson Sweet');
  assert.equal(entryBack().textContent, 'Back to Watermelon');
});

test('an entry shown by Next keeps the Back of the entry it took the place of', async () => {
  await openCultivarFromFamily();
  // Next shows another cultivar in the place of this one: Back still leads to the crop.
  await click('Next');
  assert.equal(entryTitle(), 'Sugar Baby');
  assert.equal(entryBack().textContent, 'Back to Watermelon');
});

test('Back goes through the entries opened one from another, then to the list they started from', async () => {
  await openCultivarFromFamily();
  await goBack();
  assert.equal(entryTitle(), 'Watermelon');
  assert.equal(currentSection(), 'Crops');
  await goBack();
  assert.equal(entryTitle(), 'Cucurbitaceae');
  assert.equal(currentSection(), 'Families');
  await goBack();
  assert.equal(entryBack(), null);
  assert.equal(currentSection(), 'Families');
});

test('the list Back returns to is where it was left, with the focus on the entry opened from it', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 120;
  button('View Cucurbitaceae').focus();
  await click('View Cucurbitaceae');
  await click('Open crop Watermelon');
  await goBack();
  await goBack();
  assert.equal(scroller.scrollTop, 120);
  assert.ok(document.activeElement === button('View Cucurbitaceae'), 'the focus returns to the family opened');
});

test('while Back leads to another entry, a button shows the list of the section, and nothing stays open behind it', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await click('View Cucurbitaceae');
  await click('Open crop Watermelon');
  assert.equal(backLineButtons().length, 2);
  await click('List of crops');
  assert.equal(currentSection(), 'Crops');
  assert.equal(entryBack(), null);
  assert.deepEqual(rows(), ['Melon / Cucurbitaceae', 'Tomato / Solanaceae', 'Watermelon / Cucurbitaceae']);
  await showCatalogueSection('families');
  assert.equal(entryBack(), null, 'the family the browsing started from is closed too');
  assert.ok(button('View Cucurbitaceae'));
});

// Melon opened from the crops, their list scrolled down first: answers the part of the page that scrolls.
async function openMelonFromScrolledList() {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await showCatalogueSection('plants');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 210;
  await click('View Melon');
  return scroller;
}

test('the section of an open entry, pressed again, shows its list where it was', async () => {
  const scroller = await openMelonFromScrolledList();
  await pressSection('Crops');
  assert.equal(currentSection(), 'Crops');
  assert.equal(entryBack(), null);
  assert.ok(button('View Melon'));
  assert.equal(scroller.scrollTop, 210);
});

test('a section left for another with an entry open shows its list where it was when it is opened again', async () => {
  const scroller = await openMelonFromScrolledList();
  await showCatalogueSection('families');
  assert.equal(entryBack(), null);
  assert.equal(scroller.scrollTop, 0);
  await showCatalogueSection('plants');
  assert.equal(entryBack(), null);
  assert.ok(button('View Melon'));
  assert.equal(scroller.scrollTop, 210);
});

// Melon opened by an administrator from the crops, with a name typed and not saved: answers the fixture.
async function typeOnMelon() {
  const data = browsingFixture(true);
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit Melon');
  await change('details-name', 'Changed');
  return data;
}

test('a section pressed with typed changes asks first, and Stay keeps the entry open', async () => {
  await typeOnMelon();
  await showCatalogueSection('families');
  await click('Stay');
  assert.equal(currentSection(), 'Crops');
  assert.equal(document.getElementById('details-name').value, 'Changed');
});

test('the section of the entry itself asks the same: Discard and leave shows its list with nothing saved', async () => {
  const data = await typeOnMelon();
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
    assert.equal(backLineButtons().length, 1);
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

test('on a phone the sections stay offered while an entry is open, under them its Back', async (t) => {
  t.after(emulatePhone());
  await open(CataloguePage, { onBack() {} }, browsingFixture());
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
});

test('on a phone the Back of an entry stays in the catalogue, which the arrow of the header leaves', async (t) => {
  t.after(emulatePhone());
  let returns = 0;
  await open(CataloguePage, { onBack: () => returns++ }, browsingFixture());
  await click('View Cucurbitaceae');
  await click('Open crop Watermelon');
  await goBack();
  assert.equal(document.querySelector('select[aria-label="Catalogue sections"]').value, 'families');
  assert.equal(entryTitle(), 'Cucurbitaceae');
  assert.equal(returns, 0);
  await click('Back to gardens');
  assert.equal(returns, 1);
});

test('the crops are narrowed by a family that has crops, together with the search', async () => {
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
  await change('catalogue-search-filter', '');
  assert.equal(rows().length, 3);
});

test('the entries beside a crop opened from the narrowed list are those of the family chosen', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await showCatalogueSection('plants');
  await change('catalogue-search-filter', 'family');
  await click('View Melon');
  assert.equal(button('Previous').disabled, true);
  await click('Next');
  assert.equal(entryTitle(), 'Watermelon');
  assert.equal(button('Next').disabled, true, 'Tomato is not of the family chosen');
});

test('the family chosen is kept behind an entry and behind another section', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await showCatalogueSection('plants');
  await change('catalogue-search-filter', 'family');
  await click('View Melon');
  await goBack();
  assert.equal(chosen('catalogue-search-filter'), 'family');
  await showCatalogueSection('families');
  await showCatalogueSection('plants');
  assert.equal(chosen('catalogue-search-filter'), 'family');
  assert.deepEqual(rows(), ['Melon / Cucurbitaceae', 'Watermelon / Cucurbitaceae']);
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

test("a family's page shows its crops in their list, narrowed and without the search left there", async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await showCatalogueSection('plants');
  await change('catalogue-search', 'melon');
  await showCatalogueSection('families');
  await click('View Solanaceae');
  await click('Show in the crops list');
  assert.equal(currentSection(), 'Crops');
  assert.equal(entryBack(), null);
  assert.equal(chosen('catalogue-search-filter'), 'family-other');
  assert.equal(document.getElementById('catalogue-search').value, '');
  assert.deepEqual(rows(), ['Tomato / Solanaceae']);
});

test("a crop's page shows its cultivars in their list, narrowed by the crop", async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await showCatalogueSection('plants');
  await click('View Watermelon');
  await click('Show in the cultivars list');
  assert.equal(currentSection(), 'Cultivars');
  assert.equal(entryBack(), null);
  assert.equal(chosen('reference-search-filter'), 'crop');
  assert.deepEqual(rows(), ['Crimson Sweet / Watermelon', 'Sugar Baby / Watermelon']);
});

test('a family without crops and a crop without cultivars have no list to show', async () => {
  await open(CataloguePage, { onBack() {} }, browsingFixture());
  await click('View Apiaceae');
  assert.equal(button('Show in the crops list'), undefined, 'a family without crops has nothing to show');
  await showCatalogueSection('plants');
  await click('View Tomato');
  assert.equal(button('Show in the cultivars list'), undefined, 'a crop without cultivars has nothing to show');
});

// The catalogue page in Italian.
const Italian = (props) => createElement(I18nProvider, { locale: 'it' }, createElement(CataloguePage, props));

test('in Italian, the Back of an entry names the list of its section, then the entry it was opened from', async () => {
  await open(Italian, { onBack() {} }, browsingFixture());
  const backLine = () => shownAll('nav[aria-label="Ritorno nel catalogo"] button').map((item) => item.textContent);
  await click('Visualizza Cucurbitaceae');
  assert.deepEqual(backLine(), ['Elenco famiglie']);
  await click('Apri coltura Watermelon');
  assert.deepEqual(backLine(), ['Torna a Cucurbitaceae', 'Elenco colture']);
});
