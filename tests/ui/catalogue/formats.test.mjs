/*
 * The formats of a crop and of a cultivar as a person edits and reads them: a list with a box that
 * adds a value and offers those the catalogue already uses, in the crop editor and in the forms
 * of a new crop and a new cultivar. See docs/catalogues.md, "Formats".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  CataloguePage,
  change,
  click,
  createElement,
  fixture,
  I18nProvider,
  open,
  showCatalogueSection,
} from '../../support/ui/catalogue.mjs';
import { emulatePhone } from '../../support/ui/dom.mjs';

// The fixture's Watermelon comes as F1, a second crop as F1 and Organic; the cultivar has no list of its own.
function withFormats(isAdmin = true) {
  const data = fixture(isAdmin);
  const [watermelon] = data.catalogue.crops;
  data.catalogue.crops = [
    { ...watermelon, id: 'melon', name: 'Melon', formats: ['Organic', 'F1'] },
    { ...watermelon, formats: ['F1'] },
  ];
  return data;
}

// The whole field of the box `id`: the box, its button, the formats listed and the hint under them.
const fieldOf = (id) => document.getElementById(document.getElementById(id).getAttribute('list')).parentElement;

const listed = (id) => [...fieldOf(id).querySelectorAll('ul li > span')].map((item) => item.textContent);

const offered = (id) => [...fieldOf(id).querySelectorAll('datalist option')].map((option) => option.value);

const hint = (id) => fieldOf(id).textContent;

async function key(id, name) {
  const event = new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
  await act(async () => document.getElementById(id).dispatchEvent(event));
  return event;
}

const leave = (id) =>
  act(async () => document.getElementById(id).dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })));

async function editCrop(data, name) {
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click(`Edit ${name}`);
}

test('the crop editor lists the formats of a crop and offers the others the catalogue uses', async () => {
  await editCrop(withFormats(), 'Watermelon');
  assert.deepEqual(listed('details-formats'), ['F1']);
  assert.deepEqual(offered('details-formats'), ['Organic'], 'what the crop already lists is not offered again');
  assert.equal(button('Add').disabled, true, 'nothing typed, nothing to add');
});

test('a format added with the button is listed and offered no more, its box empty again', async () => {
  await editCrop(withFormats(), 'Watermelon');
  await change('details-formats', 'Organic');
  await click('Add');
  assert.deepEqual(listed('details-formats'), ['F1', 'Organic']);
  assert.equal(document.getElementById('details-formats').value, '');
  assert.deepEqual(offered('details-formats'), []);
});

test('Enter adds what is typed without saving, never a format twice whatever its capitals', async () => {
  const data = withFormats();
  await editCrop(data, 'Watermelon');
  await change('details-formats', 'Organic');
  await click('Add');
  await change('details-formats', ' f1 ');
  assert.equal((await key('details-formats', 'Enter')).defaultPrevented, true, 'Enter adds; it does not save');
  assert.deepEqual(listed('details-formats'), ['F1', 'Organic'], 'a format is listed once, whatever its capitals');
  assert.deepEqual(data.writes, []);
});

test('a format removed leaves the list, which is saved as it stands', async () => {
  const data = withFormats();
  await editCrop(data, 'Watermelon');
  await change('details-formats', 'Organic');
  await click('Add');
  await change('details-formats', 'Heirloom');
  await key('details-formats', 'Enter');
  await click('Remove F1');
  assert.deepEqual(listed('details-formats'), ['Organic', 'Heirloom']);
  await click('Save');
  assert.deepEqual(data.writes.at(-1).details.formats, ['Organic', 'Heirloom']);
});

test('a format typed and not added is taken when its box is left, so Save does not lose it', async () => {
  const data = withFormats();
  await editCrop(data, 'Watermelon');
  await change('details-formats', 'Grafted');
  await leave('details-formats');
  assert.deepEqual(listed('details-formats'), ['F1', 'Grafted']);
  await click('Save');
  assert.deepEqual(data.writes.at(-1).details.formats, ['F1', 'Grafted']);
});

test('a cultivar with no formats shows its crop’s as inherited, until it has its own', async () => {
  const data = withFormats();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await act(async () => document.querySelector('[data-detail-entry="cultivar"]').click());
  assert.deepEqual(listed('details-formats'), []);
  assert.match(hint('details-formats'), /Inherited: F1/);
  assert.deepEqual(offered('details-formats'), ['F1', 'Organic']);
  await change('details-formats', 'Grafted');
  await click('Add');
  assert.deepEqual(listed('details-formats'), ['Grafted']);
  assert.doesNotMatch(hint('details-formats'), /Inherited/);
  await click('Save');
  assert.deepEqual(data.writes.at(-1).details.formats, ['Grafted']);
});

// The form of a new cultivar, no crop chosen yet.
async function newCultivar(data) {
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await click('Add cultivar');
}

test('a new cultivar says which formats the crop chosen would give it', async () => {
  await newCultivar(withFormats());
  assert.doesNotMatch(hint('reference-formats'), /Inherited/);
  await change('reference-crop_id', 'melon');
  assert.match(hint('reference-formats'), /Inherited: Organic and F1/);
});

test('a new cultivar with no formats of its own is saved with an empty list', async () => {
  const data = withFormats();
  await newCultivar(data);
  await change('reference-crop_id', 'melon');
  await change('reference-name', 'Charentais');
  await click('Save entry');
  assert.deepEqual(data.writes.at(-1).details.formats, [], 'none of its own is an empty list');
});

test('a new cultivar takes formats of its own, by Enter and by the button', async () => {
  const data = withFormats();
  await newCultivar(data);
  await change('reference-crop_id', 'melon');
  await change('reference-name', 'Galia');
  await change('reference-formats', 'Grafted');
  await key('reference-formats', 'Enter');
  await change('reference-formats', 'F1');
  await click('Add');
  assert.deepEqual(listed('reference-formats'), ['Grafted', 'F1']);
  await click('Save entry');
  assert.deepEqual(data.writes.at(-1).details.formats, ['Grafted', 'F1']);
});

test('a new crop takes formats, offered from those the catalogue uses', async () => {
  const data = withFormats();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Add crop');
  assert.deepEqual(offered('crop-formats'), ['F1', 'Organic']);
  await change('catalogue-family', 'family');
  await change('catalogue-entry-name', 'Pumpkin');
  await change('crop-formats', 'F1');
  await click('Add');
  assert.deepEqual(listed('crop-formats'), ['F1']);
  assert.deepEqual(offered('crop-formats'), ['Organic']);
  await click('Save entry');
  assert.deepEqual(data.writes.at(-1).details.formats, ['F1']);
});

test('a reader sees the formats of a crop on its page, and nothing to change them with', async () => {
  await open(CataloguePage, { onBack() {} }, withFormats(false));
  await showCatalogueSection('plants');
  await click('View Melon');
  assert.match(document.body.textContent, /Formats\s*Organic and F1/);
  assert.equal(document.getElementById('details-formats'), null);
  assert.equal(button('Add'), undefined);
});

test('on a phone a crop reached from its family takes a format, loses one and saves what is left', async (t) => {
  t.after(emulatePhone());
  const data = withFormats();
  await open(CataloguePage, { onBack() {} }, data);
  // A phone offers the sections as one list to choose from.
  const sections = document.querySelector('select[aria-label="Catalogue sections"]');
  await act(async () => {
    sections.value = 'plants';
    sections.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await click('Edit Watermelon');
  assert.deepEqual(listed('details-formats'), ['F1']);
  await change('details-formats', 'Organic');
  await click('Add');
  await click('Remove F1');
  assert.deepEqual(listed('details-formats'), ['Organic']);
  await click('Save');
  assert.deepEqual(data.writes.at(-1).details.formats, ['Organic']);
});

test('on a phone a reader sees the formats of a crop on its page', async (t) => {
  t.after(emulatePhone());
  await open(CataloguePage, { onBack() {} }, withFormats(false));
  await click('View Cucurbitaceae');
  await click('Open crop Melon');
  assert.match(document.body.textContent, /Formats\s*Organic and F1/);
  assert.equal(button('Add'), undefined);
});

test('in Italian, the formats a cultivar takes from its crop are a list in Italian', async () => {
  const Italian = (props) => createElement(I18nProvider, { locale: 'it' }, createElement(CataloguePage, props));
  await open(Italian, { onBack() {} }, withFormats());
  await click('Piante');
  await click('Varietà');
  await click('Aggiungi varietà');
  await change('reference-crop_id', 'melon');
  assert.match(hint('reference-formats'), /Ereditato: Organic e F1/);
});
