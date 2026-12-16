/*
 * One text per kind of failure. A lost connection, an answer the app does not know and a
 * change made by someone else each read the same on two screens of the catalogue that had
 * their own words for it. The garden's side is in tests/ui/notes/failed-delete.test.mjs and
 * tests/ui/garden-workspace/workspace.test.mjs.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { change, CataloguePage, click, open, showCatalogueSection } from '../../support/ui/catalogue.mjs';

const red = { todo: 'red: one text per kind of failure (Stage 5)' };

// A network failure comes back from Supabase with an empty code.
const noAnswer = () => Promise.reject({ message: 'TypeError: Failed to fetch', code: '' });

// What the product form says when its save fails as `fail` arranges.
async function productSave(fail) {
  await open(CataloguePage, { userId: 'admin', onBack() {} });
  await click('Products');
  await click('Add product');
  await change('ground-name', 'New product');
  await change('ground-category', 'products-organic');
  fail(globalThis.__fixture);
  await click('Save entry');
  return document.querySelector('[role="alert"]')?.textContent ?? '';
}

// What the seed mixture form says when its save fails as `fail` arranges.
async function mixtureSave(fail) {
  await open(CataloguePage, { userId: 'admin', onBack() {} });
  await showCatalogueSection('seed_mixtures');
  await click('Edit');
  await change('mixture-percentage-0', '60');
  await click('Add component');
  await change('mixture-crop-1', 'crop');
  await change('mixture-percentage-1', '40');
  fail(globalThis.__fixture);
  await click('Save entry');
  return document.body.textContent;
}

test('a save without a connection reads the same for a product and a seed mixture', red, async () => {
  const fail = (data) => (data.saveWait = noAnswer);
  const words = /Could not connect\. Check your connection and try again\./;
  assert.match(await productSave(fail), words);
  assert.match(await mixtureSave(fail), words);
});

test('an answer the app does not know says something went wrong, not that the connection failed', red, async () => {
  const fail = (data) => (data.saveError = 'XX000');
  const words = /Something went wrong\. Try again\./;
  assert.match(await productSave(fail), words);
  const mixture = await mixtureSave(fail);
  assert.match(mixture, words);
  assert.doesNotMatch(mixture, /connection/);
});

test('a seed mixture someone else changed says so in the words every screen uses', red, async () => {
  assert.match(
    await mixtureSave((data) => (data.saveError = '40001')),
    /Someone changed this\. Reload and try again\./,
  );
});
