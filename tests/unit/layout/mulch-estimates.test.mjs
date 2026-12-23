import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { chips, mulchArea, straw } from '../../support/fixtures/mulch.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { defaultMulchWeightPerUnit, estimateMulchLayer, formatMulchEstimate, formatMulchQuantity, totalMulchEstimates } =
  await loadModule('src/domain/layout/mulchEstimate.ts', 'mulch-estimates');

after(cleanupModules);

test('estimates add every layer across areas, group by material and unit, and flag partial totals', () => {
  const bulk = { ...straw, estimateMode: 'bulk', defaultDepthCm: 5 };
  const fabric = { id: 'fabric', name: 'Landscape fabric', estimateMode: 'sheet' };
  const first = mulchArea({
    mulch: [
      { id: 'straw-a', material: bulk },
      { id: 'fabric', material: fabric },
      { id: 'straw-b', material: bulk },
    ],
  });
  assert.deepEqual(
    totalMulchEstimates([first]).map(({ unit, quantity }) => [unit, quantity]),
    [
      ['L', 200],
      ['m²', 2],
    ],
  );
  const second = mulchArea({
    widthCm: 50,
    mulch: [
      { id: 'straw-override', material: bulk, depthCm: 2.5 },
      { id: 'straw-missing', material: { ...straw, estimateMode: 'bulk' } },
      { id: 'chips-missing', material: chips },
      { id: 'straw-sheet', material: { ...straw, estimateMode: 'sheet' } },
    ],
  });
  assert.deepEqual(
    totalMulchEstimates([first, second]).map(({ material, unit, quantity, layersWithoutDepth }) => [
      material.id,
      unit,
      quantity,
      layersWithoutDepth,
    ]),
    [
      [straw.id, 'L', 225, 1],
      [fabric.id, 'm²', 2, 0],
      [chips.id, 'L', null, 1],
      [straw.id, 'm²', 1, 0],
    ],
  );
  assert.equal(formatMulchQuantity(2.5, 'L', 'it'), '3 L');
  assert.equal(formatMulchQuantity(0.0025, 'm²', 'it'), '0,0025 m²');
  assert.equal(formatMulchQuantity(0.25, 'm²', 'en'), '0.25 m²');
  assert.equal(formatMulchQuantity(0.75, 'm²', 'en'), '0.75 m²');
  assert.equal(formatMulchQuantity(0.999, 'm²', 'it'), '0,999 m²');
  assert.equal(formatMulchQuantity(1, 'm²', 'en'), '1 m²');
  assert.equal(formatMulchQuantity(0, 'm²', 'en'), '0 m²');
});

test('a material with no estimate mode is bulk with no default depth, and living mulch has no material quantity', () => {
  const area = mulchArea();
  for (const name of ['paglia', 'cartone', 'Green manure cuttings']) {
    assert.deepEqual(estimateMulchLayer(area, { material: { ...straw, name } }), {
      unit: 'L',
      quantity: null,
      weightKg: null,
    });
  }
  assert.deepEqual(estimateMulchLayer(area, { material: { ...straw, name: 'paglia' }, depthCm: 5 }), {
    unit: 'L',
    quantity: 100,
    weightKg: 4,
  });
  assert.deepEqual(estimateMulchLayer(area, { material: { ...straw, name: 'paglia', estimateMode: 'bulk' } }), {
    unit: 'L',
    quantity: null,
    weightKg: null,
  });
  assert.equal(estimateMulchLayer(area, { material: { ...straw, cropId: 'crop' } }), undefined);
});

test('kilograms use unrounded layer estimates and distinguish missing weights from missing depths', () => {
  const layer = { material: { ...chips, estimateMode: 'bulk', defaultDepthCm: 2.5 } };
  const smallArea = mulchArea({ widthCm: 50, lengthCm: 50 });
  const measured = { ...layer, weightPerUnit: 120 };
  const single = estimateMulchLayer(smallArea, measured);
  assert.deepEqual(single, { unit: 'L', quantity: 6.25, weightKg: 0.75 });
  assert.equal(formatMulchEstimate(single, 'en'), '6 L · 1 kg');
  const [total] = totalMulchEstimates([{ ...smallArea, mulch: [measured, measured, layer] }]);
  assert.equal(total.layersWithoutWeight, 1);
  assert.equal(total.layersWithoutDepth, 0);
  assert.equal(formatMulchEstimate(total, 'en'), '19 L · 2 kg');
  const sheet = { material: { ...chips, estimateMode: 'sheet' }, weightPerUnit: 0.4 };
  const [sheetTotal] = totalMulchEstimates([mulchArea({ mulch: [sheet, sheet] })]);
  assert.equal(formatMulchEstimate(sheetTotal, 'en'), '4 m² · 2 kg');
});

test('leaves have their starter weight under the Italian name too', () => {
  const leaves = (name) => ({ id: name, name, notes: '', version: 1 });
  assert.equal(defaultMulchWeightPerUnit(leaves('Leaves'), 'bulk'), 135);
  assert.equal(defaultMulchWeightPerUnit(leaves('Foglie'), 'bulk'), 135);
});

test('a small weight or volume keeps two digits instead of reading 0', { todo: 'red: 0 kg' }, () => {
  assert.equal(formatMulchQuantity(0.42, 'kg', 'en'), '0.42 kg');
  assert.equal(formatMulchQuantity(0.42, 'kg', 'it'), '0,42 kg');
  assert.equal(formatMulchQuantity(3.46, 'kg', 'en'), '3.5 kg');
  assert.equal(formatMulchQuantity(9.96, 'L', 'en'), '10 L');
  assert.equal(formatMulchQuantity(12.5, 'kg', 'it'), '13 kg');
  assert.equal(formatMulchQuantity(0, 'kg', 'en'), '0 kg');
});
