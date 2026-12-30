import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { chips, mulchArea, straw } from '../../support/fixtures/mulch.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { defaultMulchWeightPerUnit, estimateMulchLayer, formatMulchEstimate, formatMulchQuantity, totalMulchEstimates } =
  await loadModule('src/domain/layout/mulchEstimate.ts', 'mulch-estimates');

after(cleanupModules);

// The catalogue's looks: none, and those that give the two fixture materials a look.
const noLooks = new Map();
const looksOf = (...pairs) => new Map(pairs.map(([material, look]) => [material.id, look]));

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
    totalMulchEstimates([first], noLooks).map(({ unit, quantity }) => [unit, quantity]),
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
    totalMulchEstimates([first, second], noLooks).map(({ material, unit, quantity, layersWithoutDepth }) => [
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
  const strawLook = looksOf([straw, 'straw']);
  assert.deepEqual(estimateMulchLayer(area, { material: straw }, strawLook), {
    unit: 'L',
    quantity: null,
    weightKg: null,
  });
  assert.deepEqual(estimateMulchLayer(area, { material: straw, depthCm: 5 }, strawLook), {
    unit: 'L',
    quantity: 100,
    weightKg: 4,
  });
  assert.deepEqual(estimateMulchLayer(area, { material: { ...straw, estimateMode: 'bulk' } }, strawLook), {
    unit: 'L',
    quantity: null,
    weightKg: null,
  });
  assert.equal(estimateMulchLayer(area, { material: { ...straw, cropId: 'crop' } }, strawLook), undefined);
});

test('a layer with no weight of its own is weighed by the look the catalogue gives its material now', () => {
  const area = mulchArea();
  const layer = { material: { ...straw, look: 'bark' }, depthCm: 5 };
  const weightKg = (looks) => estimateMulchLayer(area, layer, looks).weightKg;
  assert.equal(weightKg(looksOf([straw, 'straw'])), 4);
  assert.equal(weightKg(looksOf([straw, 'hay'])), 6.4, 'a look changed in the catalogue changes the weight');
  assert.equal(weightKg(noLooks), null, 'neither the name nor a look on the layer’s copy stands in');
  assert.equal(weightKg(looksOf([straw, 'other'])), null);
  assert.equal(estimateMulchLayer(area, { ...layer, weightPerUnit: 100 }, looksOf([straw, 'straw'])).weightKg, 10);
  const [total] = totalMulchEstimates([{ ...area, mulch: [layer, layer] }], looksOf([straw, 'straw']));
  assert.equal(total.weightKg, 8);
});

test('kilograms use unrounded layer estimates and distinguish missing weights from missing depths', () => {
  const layer = { material: { ...chips, estimateMode: 'bulk', defaultDepthCm: 2.5 } };
  const smallArea = mulchArea({ widthCm: 50, lengthCm: 50 });
  const measured = { ...layer, weightPerUnit: 120 };
  const single = estimateMulchLayer(smallArea, measured, noLooks);
  assert.deepEqual(single, { unit: 'L', quantity: 6.25, weightKg: 0.75 });
  assert.equal(formatMulchEstimate(single, 'en'), '6 L · 0.75 kg');
  const [total] = totalMulchEstimates([{ ...smallArea, mulch: [measured, measured, layer] }], noLooks);
  assert.equal(total.layersWithoutWeight, 1);
  assert.equal(total.layersWithoutDepth, 0);
  assert.equal(formatMulchEstimate(total, 'en'), '19 L · 1.5 kg');
  const sheet = { material: { ...chips, estimateMode: 'sheet' }, weightPerUnit: 0.4 };
  const [sheetTotal] = totalMulchEstimates([mulchArea({ mulch: [sheet, sheet] })], noLooks);
  assert.equal(formatMulchEstimate(sheetTotal, 'en'), '4 m² · 1.6 kg');
});

const named = (name, values = {}) => ({ id: name, name, notes: '', version: 1, ...values });

test('a material has the starter weight of its look, whatever its name says', () => {
  const bulk = (look) => defaultMulchWeightPerUnit(named('Mulch'), 'bulk', look);
  assert.deepEqual(['leaves', 'hay', 'straw', 'grass', 'bark'].map(bulk), [135, 64, 40, 250, 205]);
  assert.ok(Math.abs(bulk('compost') - 4 / 0.03) < 1e-9, 'compost: 4 kg/m² at 3 cm');
  const sheet = (look, values) => defaultMulchWeightPerUnit(named('Mulch', values), 'sheet', look);
  assert.equal(sheet('cardboard'), 0.5);
  assert.equal(sheet('fabric', { categoryCode: 'synthetic' }), 0.1);
  assert.equal(defaultMulchWeightPerUnit(named('Foglie'), 'bulk', 'leaves'), 135);
  assert.equal(defaultMulchWeightPerUnit(named('Leaves'), 'bulk', 'straw'), 40, 'the look, not the name');
});

test('a material whose look is other, or unknown, has no starter weight', () => {
  for (const name of ['Leaves', 'Foglie', 'paglia', 'Compost', 'Cardboard', 'Landscape fabric']) {
    assert.equal(defaultMulchWeightPerUnit(named(name), 'bulk', 'other'), undefined, name);
    assert.equal(defaultMulchWeightPerUnit(named(name), 'sheet'), undefined, name);
  }
});

test('a look has a starter weight only for the way it is laid', () => {
  assert.equal(defaultMulchWeightPerUnit(named('Mulch'), 'sheet', 'straw'), undefined);
  assert.equal(defaultMulchWeightPerUnit(named('Mulch'), 'bulk', 'cardboard'), undefined);
});

test('fabric is weighed in the synthetic category alone, and the other looks in the organic one', () => {
  const weight = (look, mode, categoryCode) => defaultMulchWeightPerUnit(named('Mulch', { categoryCode }), mode, look);
  assert.equal(weight('fabric', 'sheet', 'synthetic'), 0.1);
  assert.equal(weight('fabric', 'sheet', 'organic'), undefined);
  assert.equal(weight('straw', 'bulk', 'organic'), 40);
  assert.equal(weight('straw', 'bulk', 'synthetic'), undefined);
});

test('what a material is comes before its look: compost by its role weighs as compost, and cuttings have no weight', () => {
  const compost = defaultMulchWeightPerUnit(named('Mulch'), 'bulk', 'compost');
  assert.equal(defaultMulchWeightPerUnit(named('My own', { role: 'compost' }), 'bulk', 'straw'), compost);
  assert.equal(defaultMulchWeightPerUnit(named('My own', { role: 'compost' }), 'bulk'), compost);
  const cuttings = named('Cuttings', { role: 'green_manure_cuttings' });
  assert.equal(defaultMulchWeightPerUnit(cuttings, 'bulk', 'grass'), undefined);
  assert.equal(defaultMulchWeightPerUnit(named('Clover', { categoryCode: 'living' }), 'bulk', 'grass'), undefined);
});

test('a small weight keeps its decimals instead of reading 0 kg', () => {
  assert.equal(formatMulchQuantity(0.42, 'kg', 'en'), '0.42 kg');
  assert.equal(formatMulchQuantity(0.42, 'kg', 'it'), '0,42 kg');
  assert.equal(formatMulchQuantity(3.46, 'kg', 'en'), '3.5 kg');
  assert.equal(formatMulchQuantity(9.96, 'kg', 'en'), '10 kg');
  assert.equal(formatMulchQuantity(12.5, 'kg', 'it'), '13 kg');
  assert.equal(formatMulchQuantity(0, 'kg', 'en'), '0 kg');
});
