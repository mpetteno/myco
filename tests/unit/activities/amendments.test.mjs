/*
 * The line that spreads a material of the catalogue: worked out from advice, under the id that
 * names its first area and the material, or added by hand, under an id of its own.
 * See docs/activities.md, "Base dressing".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { materialLine } = await loadModule('src/domain/activities/amendments.ts', 'amendments');

after(cleanupModules);

const compost = { kind: 'compost', name: 'Compost', category: { id: 'composts' }, product: undefined, fullDose: 3000 };
const product = { ...compost, name: 'Garden compost', product: { id: 'garden-compost' } };

test('a line worked out from advice is named by its first area and by what the material is', () => {
  assert.deepEqual(materialLine(compost, 8000, ['area-1', 'area-3']), {
    id: 'area-1:compost:category',
    kind: 'compost',
    name: 'Compost',
    categoryId: 'composts',
    productId: undefined,
    grams: 8000,
    fullDose: 3000,
    areaIds: ['area-1', 'area-3'],
  });
  assert.equal(materialLine(product, 8000, ['area-2']).id, 'area-2:compost:product');
  assert.equal(materialLine(compost, 1, ['a'.repeat(200)]).id, `${'a'.repeat(80)}:compost:category`);
});

test('a line added by hand keeps the id it comes with, on areas and on the whole bed', () => {
  assert.deepEqual(materialLine(product, 500, [], 'by-hand'), {
    id: 'by-hand',
    kind: 'compost',
    name: 'Garden compost',
    categoryId: 'composts',
    productId: 'garden-compost',
    grams: 500,
    fullDose: 3000,
    areaIds: [],
  });
  assert.equal(materialLine(compost, 500, ['area-1'], 'by-hand').id, 'by-hand');
});
