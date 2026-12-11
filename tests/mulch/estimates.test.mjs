import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupModules, loadModule } from '../auth/helpers.mjs';
import { chips, mulchArea, straw } from './fixtures.mjs';

const { estimateMulchLayer, formatMulchEstimate, formatMulchQuantity, totalMulchEstimates } = await loadModule('src/features/mulch/mulchEstimate.ts', 'mulch-estimates');
after(cleanupModules);

test('estimates add every layer across areas, group by material and unit, and flag partial totals', () => {
  const bulk = { ...straw, estimateMode: 'bulk', defaultDepthCm: 5 };
  const fabric = { id: 'fabric', name: 'Landscape fabric', estimateMode: 'sheet' };
  const first = mulchArea({ layers: [
    { id: 'straw-a', material: bulk }, { id: 'fabric', material: fabric }, { id: 'straw-b', material: bulk },
  ] });
  assert.deepEqual(totalMulchEstimates([first]).map(({ unit, quantity }) => [unit, quantity]), [['L', 200], ['m²', 2]]);
  const second = mulchArea({ widthCm: 50, layers: [
    { id: 'straw-override', material: bulk, depthCm: 2.5 },
    { id: 'straw-missing', material: { ...straw, estimateMode: 'bulk' } },
    { id: 'chips-missing', material: chips },
    { id: 'straw-sheet', material: { ...straw, estimateMode: 'sheet' } },
  ] });
  assert.deepEqual(totalMulchEstimates([first, second]).map(({ material, unit, quantity, missingDepth }) => [material.id, unit, quantity, missingDepth]), [
    [straw.id, 'L', 225, 1], [fabric.id, 'm²', 2, 0], [chips.id, 'L', null, 1], [straw.id, 'm²', 1, 0],
  ]);
  assert.equal(formatMulchQuantity(2.5, 'L', 'it'), '3 L');
  assert.equal(formatMulchQuantity(0.0025, 'm²', 'it'), '0,0025 m²');
  assert.equal(formatMulchQuantity(0.25, 'm²', 'en'), '0.25 m²');
  assert.equal(formatMulchQuantity(0.75, 'm²', 'en'), '0.75 m²');
  assert.equal(formatMulchQuantity(0.999, 'm²', 'it'), '0,999 m²');
  assert.equal(formatMulchQuantity(1, 'm²', 'en'), '1 m²');
  assert.equal(formatMulchQuantity(0, 'm²', 'en'), '0 m²');
});

test('older snapshots use starter presets and living mulch continues without a material quantity', () => {
  const area = mulchArea();
  for (const [name, expected] of [
    ['paglia', { unit: 'L', quantity: 100, weightKg: 4 }], ["sfalci d'erba", { unit: 'L', quantity: 10, weightKg: 2.5 }],
    ['cartone', { unit: 'm²', quantity: 2, weightKg: 1 }], ['Green manure cuttings', { unit: 'L', quantity: null, weightKg: null }],
  ]) {
    assert.deepEqual(estimateMulchLayer(area, { material: { ...straw, name } }), expected);
  }
  assert.deepEqual(estimateMulchLayer(area, { material: { ...straw, name: 'paglia', estimateMode: 'bulk' } }), { unit: 'L', quantity: null, weightKg: null });
  assert.equal(estimateMulchLayer(area, { material: { ...straw, plantTypeId: 'crop' } }), undefined);
});

test('kilograms use unrounded layer estimates and distinguish missing weights from missing depths', () => {
  const layer = { material: { ...chips, estimateMode: 'bulk', defaultDepthCm: 2.5 } };
  const smallArea = mulchArea({ widthCm: 50, lengthCm: 50 });
  const measured = { ...layer, weightPerUnit: 120 };
  const single = estimateMulchLayer(smallArea, measured);
  assert.deepEqual(single, { unit: 'L', quantity: 6.25, weightKg: 0.75 });
  assert.equal(formatMulchEstimate(single, 'en'), '6 L · 1 kg');
  const [total] = totalMulchEstimates([{ ...smallArea, layers: [measured, measured, layer] }]);
  assert.equal(total.missingWeight, 1);
  assert.equal(total.missingDepth, 0);
  assert.equal(formatMulchEstimate(total, 'en'), '19 L · 2 kg');
  const sheet = { material: { ...chips, estimateMode: 'sheet' }, weightPerUnit: 0.4 };
  const [sheetTotal] = totalMulchEstimates([mulchArea({ layers: [sheet, sheet] })]);
  assert.equal(formatMulchEstimate(sheetTotal, 'en'), '4 m² · 2 kg');
});
