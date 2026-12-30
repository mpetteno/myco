import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/reference.ts', 'base-dressing');
after(cleanupModules);

const category = (preparation_kind, rate) => ({
  id: preparation_kind,
  name: preparation_kind,
  version: 1,
  preparation_kind,
  rate_amount: rate?.[0] ?? null,
  rate_unit: rate?.[1] ?? null,
});

const kinds = ['fertilizer', 'manure', 'compost', 'pelleted_manure', 'soil_amendment'];

const guidance = (values) => ({ crop_id: 'crop', cultivar_id: null, ...values });

// What a crop with this care asks of each material, by its key.
function doses(care, { categories = kinds.map((kind) => category(kind)), products = [], rates = [], cultivarId } = {}) {
  const materials = model.amendmentMaterials({ categories, products, rates }).filter(model.suggestsDose);
  const references = { plant_guidance: care };
  return Object.fromEntries(
    materials.map((material) => [
      material.key,
      model.cropDose(material, { id: 'crop', cultivarId }, references, rates),
    ]),
  );
}

test('without amounts of its own a crop is fed by its feed level', () => {
  const byLevel = (organic_feed_level) => doses([guidance({ organic_feed_level })]);
  assert.deepEqual(byLevel('abundant'), { compost: 4000, manure: 4000, pelleted_manure: 250 });
  assert.deepEqual(byLevel('medium'), { compost: 2500, manure: 3000, pelleted_manure: 150 });
  assert.deepEqual(byLevel('low'), { compost: 1000, manure: 0, pelleted_manure: 0 });
  assert.deepEqual(byLevel(null), { compost: undefined, manure: undefined, pelleted_manure: undefined });
});

test('a cultivar’s amount comes before its crop’s, and the crop’s before the feed level', () => {
  const care = [
    guidance({ organic_feed_level: 'medium', base_compost_kg: 2, base_manure_kg: 0 }),
    guidance({ cultivar_id: 'red', base_compost_kg: 3.5 }),
  ];
  assert.deepEqual(doses(care), { compost: 2000, manure: 0, pelleted_manure: 150 });
  assert.deepEqual(doses(care, { cultivarId: 'red' }), { compost: 3500, manure: 0, pelleted_manure: 150 });
  assert.equal(doses([guidance({ base_compost_kg: 1 })]).compost, 1000, 'its own amount needs no feed level');
});

test('a category’s or a product’s rate is what a demanding crop takes', () => {
  const categories = [category('manure', [3, 'kg']), category('fertilizer', [2, 'L'])];
  const product = { category_id: 'fertilizer', archived: false, rate_amount: 100, rate_unit: 'g' };
  const products = [
    { ...product, id: 'granular' },
    { ...product, id: 'gone', archived: true },
    { ...product, id: 'no-label', rate_amount: null, rate_unit: null },
    { ...product, id: 'enriched', category_id: 'manure', rate_amount: 1, rate_unit: 'kg' },
  ];
  const care = [guidance({ organic_feed_level: 'medium' })];
  assert.deepEqual(doses(care, { categories, products }), { manure: 2250, enriched: 750, granular: 60 });
  const averse = [guidance({ organic_feed_level: 'medium', base_manure_kg: 0 })];
  assert.deepEqual(doses(averse, { categories, products }), { manure: 0, enriched: 0, granular: 60 });
});

test('a crop’s own rate of a product comes first, the cultivar’s before the crop’s', () => {
  const categories = [category('fertilizer', [100, 'g'])];
  const rate = { crop_id: 'crop', cultivar_id: null, category_id: 'fertilizer', product_id: null, rate_unit: 'g' };
  const rates = [
    { ...rate, id: 'a', rate_amount: 80 },
    { ...rate, id: 'b', cultivar_id: 'red', rate_amount: 40 },
  ];
  const care = [guidance({ organic_feed_level: 'abundant' })];
  assert.deepEqual(doses(care, { categories, rates }), { fertilizer: 80 });
  assert.deepEqual(doses(care, { categories, rates, cultivarId: 'red' }), { fertilizer: 40 });
});

test('an empty amount in the crop’s form stands for the one of its feed level', () => {
  assert.equal(model.usualCareDose('base_compost_kg', 'medium'), 2.5);
  assert.equal(model.usualCareDose('base_pellets_g', 'medium'), 150);
  assert.equal(model.usualCareDose('base_manure_kg', 'low'), 0);
  assert.equal(model.usualCareDose('base_manure_kg', null), undefined);
  assert.equal(model.usualCareDose('rotation_years', 'medium'), undefined);
});
