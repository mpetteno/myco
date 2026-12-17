import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { areaPlan, rows, broadcast, unplanted, bed, mixture } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/areas.ts', 'areas');
after(cleanupModules);

test('row and broadcast areas save independently; optional mulch follows the area rectangle', () => {
  for (const area of [rows(), broadcast()]) {
    const plan = areaPlan(area);
    assert.equal(model.validateAreaPlan(plan, bed), null);
    assert.equal(model.validateGarden({ name: 'Garden', dimensions: bed, beds: [{ ...bed, areaPlan: plan }] }), null);
    area.mulch.push({ id: 'layer', material: straw });
    const mulch = model.areaMulchPlan(plan);
    assert.equal(mulch.areas[0].widthCm, area.widthCm);
    assert.equal(mulch.areas[0].layers[0].material.name, straw.name);
    assert.equal(model.validateAreaPlan(plan, bed), null);
    assert.equal(model.rowAreas(plan).length, area.kind === 'rows' ? 1 : 0);
  }
  assert.equal(model.validateAreaPlan(areaPlan(), bed), null);
  assert.equal(
    model.validateAreaPlan(areaPlan(broadcast({ name: '  ', mulch: [{ id: 'layer', material: straw }] })), bed),
    null,
  );
});

test('a planted position names a crop of the pattern: its middle number counts the crops from 0', () => {
  const verdict = (kind, positions) =>
    model.validateAreaPlan(patternPlan(patternArea(kind, { occupiedPlantPositions: positions })), bed);
  assert.equal(verdict('single', ['1:0:0']), null);
  assert.equal(verdict('alternating', ['0:1:0']), null);
  assert.equal(verdict('in-row', ['1:1:3']), null);
  assert.match(verdict('single', ['0:1:0']), /area/i);
  assert.match(verdict('alternating', ['0:2:0']), /area/i);
  assert.match(verdict('in-row', ['0:0:0', '0:7:0']), /area/i);
});

test('broadcast quantities use the entire surface and weight composition, in grams only', () => {
  const area = broadcast();
  assert.deepEqual(model.sowingQuantity(area), {
    total: 25,
    components: [
      { name: 'Type A', grams: 15 },
      { name: 'Type B', grams: 10 },
    ],
  });
  assert.equal(model.sowingQuantity({ ...area, widthCm: 50 }).total, 12.5);
  assert.match(model.validateAreaPlan(areaPlan(broadcast({ densityUnit: 'seeds_m2' })), bed), /grams/);
});

// Returns the message key, so a case fails when another rule refuses the plan first.
const keyOf = (key) => key;
const fiftyNinePercent = mixture();
fiftyNinePercent.components[0].percentage = 59;

for (const [name, plan, key] of [
  ['a missing plan', null, 'planting.validation.invalidPlan'],
  ['a plan with no fields', {}, 'planting.validation.invalidPlan'],
  ['a missing area', areaPlan(null), 'planting.validation.invalidArea'],
  ['an area off the 5 cm grid', areaPlan(rows({ xCm: 1 })), 'planting.validation.areaFields'],
  ['an area wider than the bed', areaPlan(rows({ widthCm: 105 })), 'planting.validation.areaInside'],
  ['two areas that overlap', areaPlan(rows(), rows({ id: 'another' })), 'planting.validation.areaOverlap'],
  [
    'two areas with one id',
    areaPlan(rows({ lengthCm: 100 }), rows({ yCm: 100, lengthCm: 100 })),
    'planting.validation.areaFields',
  ],
  ['a sowing density of 0', areaPlan(broadcast({ density: 0 })), 'planting.validation.density'],
  ['an endless sowing density', areaPlan(broadcast({ density: Infinity })), 'planting.validation.density'],
  [
    'a mixture whose shares add up to 99%',
    areaPlan(broadcast({ sowing: { kind: 'mixture', mixture: fiftyNinePercent } })),
    'planting.validation.percentages',
  ],
  [
    'green manure with no mixture',
    areaPlan(broadcast({ sowing: null, mulch: [{ id: 'layer', material: straw }] })),
    'planting.validation.greenMixture',
  ],
  [
    'a row crop with missing snapshot fields',
    areaPlan(rows({ crop: { name: 'Missing snapshot fields' } })),
    'planting.validation.invalidSingle',
  ],
  ['an unknown purpose', areaPlan(rows({ purpose: 'invalid' })), 'planting.validation.areaFields'],
  [
    'one mulch layer id in two areas',
    areaPlan(
      rows({ lengthCm: 100, mulch: [{ id: 'same', material: straw }] }),
      rows({ id: 'another', yCm: 100, lengthCm: 100, mulch: [{ id: 'same', material: straw }] }),
    ),
    'planting.validation.layerIds',
  ],
]) {
  test(`a plan is refused for ${name}`, () => {
    assert.equal(model.validateAreaPlan(plan, bed, keyOf), key);
  });
}

test('resizing and copying keep mixed-area content and give areas and mulch independent identities', () => {
  const source = areaPlan(
    broadcast({ widthCm: 50, mulch: [{ id: 'layer', material: straw }] }),
    broadcast({ id: 'sown', xCm: 50, widthCm: 50 }),
  );
  const resized = model.resizePlanAreas(source, 'area-a', { xCm: 0, yCm: 0, widthCm: 60, lengthCm: 200 }, bed);
  assert.equal(resized[1].xCm, 60);
  assert.equal(resized[1].widthCm, 40);
  assert.equal(model.sowingQuantity(resized[1]).total, 10);
  const copy = model.copyAreaPlan(source);
  assert.notEqual(copy.areas[0].id, source.areas[0].id);
  assert.notEqual(copy.areas[0].mulch[0].id, 'layer');
  copy.areas[1].sowing.mixture.components[0].percentage = 1;
  assert.equal(source.areas[1].sowing.mixture.components[0].percentage, 60);
  const pasted = model.getPastedBed(
    { name: 'Seed bed', widthCm: 100, lengthCm: 200, areaPlan: source },
    { widthCm: 500, lengthCm: 500 },
    [],
    { id: 'copy' },
  );
  assert.notEqual(pasted.areaPlan.areas[1].id, 'sown');
  const recap = model.getGardenRecap([{ ...bed, areaPlan: source }]);
  assert.equal(recap.totalPlants, 0);
});

test('a pasted bed is named in the language it is given, and a bed clearance names no target', () => {
  const italian = (key, values) => (key === 'editor.bedCopyName' ? `${values.name} copia` : key);
  const garden = { widthCm: 500, lengthCm: 500 };
  const copied = { name: 'Orto', widthCm: 100, lengthCm: 100 };
  const first = model.getPastedBed(copied, garden, [], { id: 'copy-1', t: italian });
  assert.equal(first.name, 'Orto copia');
  const second = model.getPastedBed(copied, garden, [first], { id: 'copy-2', t: italian });
  assert.equal(second.name, 'Orto copia 2');
  assert.ok(model.getBedClearances(first, garden, []).every((guide) => !('target' in guide)));
});

test('a pasted copy of a long-named bed has a name within the limit, still unique', () => {
  const garden = { widthCm: 500, lengthCm: 500 };
  const copied = { name: 'B'.repeat(98), widthCm: 100, lengthCm: 100 };
  const first = model.getPastedBed(copied, garden, [], { id: 'copy-1' });
  assert.equal(first.name, `${'B'.repeat(95)} copy`);
  const second = model.getPastedBed(copied, garden, [first], { id: 'copy-2' });
  assert.equal(second.name, `${'B'.repeat(93)} copy 2`);
  for (const pasted of [first, second]) assert.ok(pasted.name.length <= 100, pasted.name);
});

test('mixture catalogue validates complete weight composition and cultivar-specific components', () => {
  const details = {
    name: 'Mix',
    notes: '',
    components: [
      { cropId: 'crop', cultivarId: null, percentage: 60 },
      { cropId: 'other', cultivarId: null, percentage: 40 },
    ],
  };
  assert.equal(model.validateSeedMixture(details), null);
  assert.match(model.validateSeedMixture({ ...details, components: [details.components[0]] }), /100/);
  assert.match(
    model.validateSeedMixture({
      ...details,
      components: [details.components[0], { ...details.components[0], percentage: 40 }],
    }),
    /once/,
  );
});

test('plans reject unprepared unplanted areas, green-manure rows and formats older than 5', () => {
  assert.match(model.validateAreaPlan(areaPlan(unplanted()), bed), /Choose Plant rows or Broadcast sowing/);
  assert.equal(model.validateAreaPlan(areaPlan(unplanted({ prepared: true })), bed), null);
  assert.match(model.validateAreaPlan(areaPlan(rows({ purpose: 'green_manure' })), bed), /Harvest crop/);
  for (const version of [1, 2, 3, 4]) assert.ok(model.validateAreaPlan({ ...areaPlan(rows()), version }, bed));
});

test('green manure requires a seed mixture', () => {
  const crop = { kind: 'crop', crop: mixture().components[0].crop };
  assert.match(model.validateAreaPlan(areaPlan(broadcast({ sowing: crop })), bed), /seed mixture/);
  assert.equal(model.validateAreaPlan(areaPlan(broadcast({ sowing: crop, purpose: 'crop' })), bed), null);
});

test('Harvest crop rejects seed mixtures', () => {
  assert.match(model.validateAreaPlan(areaPlan(broadcast({ purpose: 'crop' })), bed), /Choose a crop for Harvest crop/);
  assert.equal(model.validateAreaPlan(areaPlan(broadcast()), bed), null);
});

test(
  'an unplanted area with a name is labelled with it',
  { todo: 'red: an unplanted area is always labelled Unplanted (Stage 6)' },
  () => {
    assert.equal(model.areaLabel(unplanted({ name: 'Path to the shed' })), 'Path to the shed');
    assert.equal(model.areaLabel(unplanted()), 'Unplanted');
    assert.equal(model.areaLabel(rows({ name: 'Old custom name', occupiedPlantPositions: [] })), 'Unplanted');
  },
);

test('area labels derive from crop, cultivar or mixture rather than old custom names', () => {
  const named = { name: 'Old custom name' };
  assert.equal(model.areaLabel(rows(named)), 'Type A');
  assert.equal(
    model.areaLabel(
      rows({
        ...named,
        crop: { ...rows().pattern.crop, cultivarId: 'early', cultivarName: 'Early variety', cultivarVersion: 1 },
      }),
    ),
    'Early variety',
  );
  assert.equal(model.areaLabel(broadcast(named)), 'Green manure mix');
  assert.equal(
    model.areaLabel(broadcast({ ...named, purpose: 'crop', sowing: { kind: 'crop', crop: rows().pattern.crop } })),
    'Type A',
  );
  const covered = rows({ ...named, mulch: [{ id: 'layer', material: straw }] });
  assert.equal(model.areaMulchPlan(areaPlan(covered)).areas[0].name, 'Type A');
});

test('area spacing is independent and preserves border distances', () => {
  const plant = { ...rows().pattern.crop, rowSpacingCm: 100, borderDistanceCm: 15 };
  const first = rows({ widthCm: 50, rowCount: 1, rowSpacingCm: 100, crop: plant });
  const second = { ...structuredClone(first), id: 'second', xCm: 50 };
  const plan = areaPlan(first, second);
  const preview = model.previewPlanting(plan, bed);
  assert.deepEqual(
    preview.counts.map((count) => count.plants),
    [6, 6],
  );
  assert.equal(model.validateAreaPlan(plan, bed), null);
  assert.ok(preview.points.every((point) => point.xCm === 25 || point.xCm === 75));
  assert.equal(model.validateAreaPlan({ ...plan, respectAreaSpacing: true }, bed), 'Invalid area plan.');
});
