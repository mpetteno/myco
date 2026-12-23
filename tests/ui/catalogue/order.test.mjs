/*
 * The order of the catalogue's choices and what a search finds, in the language shown: by the
 * names a person sees, not by the stored ones.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CataloguePage,
  change,
  click,
  createElement,
  I18nProvider,
  navigationFixture,
  open,
} from '../../support/ui/catalogue.mjs';

const red = { todo: 'red: the order and the search follow the stored English names' };

// An Italian name, for the entry `id` of `entity`.
const inItalian = (entity, id, name) => ({
  entity,
  entry_id: id,
  locale: 'it',
  source_version: 1,
  version: 1,
  fields: { name },
});

// The catalogue whose Italian names are in another order than its English ones.
function italianFixture() {
  const data = navigationFixture();
  data.translations = {
    entries: [],
    translations: [
      inItalian('plant_families', 'family', 'Zucche'),
      inItalian('plant_families', 'family-other', 'Asteracee'),
      inItalian('crops', 'crop', 'Anguria'),
      inItalian('crops', 'melon', 'Zucchetta'),
      inItalian('crops', 'tomato', 'Pomodoro'),
      inItalian('plant_cultivars', 'cultivar', 'Zebrata'),
      inItalian('plant_cultivars', 'sugar-baby', 'Dolce'),
    ],
  };
  return data;
}

const Italian = () => createElement(I18nProvider, { locale: 'it' }, createElement(CataloguePage, { onBack() {} }));

// The names a select offers, without its first empty choice.
const offered = (id) =>
  [...document.getElementById(id).options].filter((option) => option.value).map((option) => option.textContent);

test('the families of a new crop follow the alphabet of the language', red, async () => {
  await open(Italian, {}, italianFixture());
  await click('Colture');
  await click('Aggiungi coltura');
  assert.deepEqual(offered('catalogue-family'), ['Asteracee', 'Zucche']);
});

test("the crop editor's families and linked plants follow the alphabet of the language", red, async () => {
  await open(Italian, {}, italianFixture());
  await click('Colture');
  await click('Modifica Anguria');
  assert.deepEqual(offered('details-family_id'), ['Asteracee', 'Zucche']);
  assert.deepEqual(offered('companion_rules-companion-add'), [
    'Anguria',
    'Pomodoro',
    'Zucchetta',
    'Anguria · Dolce',
    'Anguria · Zebrata',
    'Asteracee · Famiglia',
    'Zucche · Famiglia',
  ]);
});

test('the crops and cultivars of a mixture follow the alphabet of the language', red, async () => {
  await open(Italian, {}, italianFixture());
  await click('Miscugli di semi');
  await click('Modifica Cover mix');
  assert.deepEqual(offered('mixture-crop-0'), ['Anguria', 'Pomodoro', 'Zucchetta']);
  assert.deepEqual(offered('mixture-cultivar-0'), ['Dolce', 'Zebrata']);
});

test('the crops of a new cultivar follow the alphabet of the language', red, async () => {
  await open(Italian, {}, italianFixture());
  await click('Varietà');
  await click('Aggiungi voce');
  assert.deepEqual(offered('reference-crop_id'), ['Anguria', 'Pomodoro', 'Zucchetta']);
});

test('a search of the crops finds them by the family name shown', red, async () => {
  await open(Italian, {}, italianFixture());
  await click('Colture');
  await change('catalogue-search', 'Asteracee');
  const found = [...document.querySelectorAll('[data-detail-entry]')].filter((item) => !item.closest('[hidden]'));
  assert.deepEqual(
    found.map((item) => item.dataset.detailEntry),
    ['tomato'],
  );
});
