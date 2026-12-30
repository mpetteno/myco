import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { pickCrop, pickCultivar } from '../../support/ui/dom.mjs';
import {
  act,
  button,
  canvasProps,
  choose,
  click,
  deselectBed,
  leaveField,
  openBed,
  readCatalogueAgain,
  selectArea,
  type,
  typeIn,
} from '../../support/ui/layout-editor.mjs';

test('broadcast green manure calculates seed quantities, requires density and keeps mixture snapshots', async () => {
  await openBed();
  await click('Add area');
  await click('Focus area');
  const fixture = globalThis.__fixture;
  fixture.seedMixtures = [
    {
      id: 'mix',
      name: 'Cover mix',
      notes: '',
      version: 1,
      components: [{ cropId: 'type-a', cultivarId: null, percentage: 100 }],
    },
  ];
  await click('Fit bed');
  await readCatalogueAgain();
  await click('Focus area');
  await choose('area-purpose', 'green_manure');
  const writes = fixture.saves.length;
  assert.equal(document.getElementById('area-kind'), null);
  assert.equal(fixture.saves.length, writes, 'missing density remains an unsaved draft');
  await choose('seed-mixture', 'mix');
  await type('broadcast-density', '10');
  assert.equal(document.getElementById('broadcast-total').value, '20');
  assert.equal(document.getElementById('broadcast-total').readOnly, true);
  assert.equal(document.getElementById('broadcast-density-unit'), null);
  await click('Add mulch layer');
  const saved = fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.purpose, 'green_manure');
  assert.equal(saved.sowing.mixture.name, 'Cover mix');
  assert.equal(saved.sowing.mixture.components[0].crop.name, 'Type A');
  assert.equal(saved.mulch.length, 1);
  fixture.seedMixtures[0].name = 'Changed catalogue name';
  await click('Fit bed');
  await readCatalogueAgain();
  await click('Focus area');
  assert.equal(canvasProps().plan.areas[0].sowing.mixture.name, 'Cover mix');
  await type('broadcast-density', '');
  await click('Fit bed');
  await click('Back to garden');
  assert.match(document.body.textContent, /Area 1 has a value that cannot be saved: Sowing density/);
  await click('Discard and return');
});

test('broadcast crops use grams per square metre without a unit selector and quantities follow resizing', async () => {
  await openBed();
  await click('Add area');
  await choose('area-kind', 'broadcast');
  assert.equal(document.getElementById('broadcast-density-unit'), null);
  assert.ok(document.body.textContent.includes('g/m²'));
  assert.ok(!document.body.textContent.includes('Seeds per m²'));
  await type('broadcast-density', '50.5');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.densityUnit, 'g_m2');
  assert.equal(saved.density, 50.5);
  assert.equal(document.getElementById('broadcast-total').value, '101');
  const area = canvasProps().plan.areas[0];
  await act(async () => canvasProps().handlers.onBounds(area.id, { ...area, widthCm: 50 }));
  assert.equal(document.getElementById('broadcast-total').value, '51');
  await click('Summary');
  assert.match(document.body.textContent, /Broadcast sowing/);
  assert.match(document.body.textContent, /51 g/);
  await click('Back to garden');
  await deselectBed();
  await click('Summary');
  assert.match(document.querySelector('aside[aria-label="Garden summary"]').textContent, /51 g/);
});

test('purpose precedes planting method and green manure hides the method while keeping broadcast sowing', async () => {
  await openBed();
  await click('Add area');
  await click('Add mulch layer');
  const initial = canvasProps().plan.areas[0];
  assert.deepEqual(
    [...document.getElementById('area-kind').options].map((option) => option.value),
    ['rows', 'broadcast'],
  );
  assert.equal(document.getElementById('area-kind').value, 'rows');
  assert.equal(document.getElementById('area-purpose').value, 'crop');
  assert.ok(
    document.getElementById('area-purpose').compareDocumentPosition(document.getElementById('area-kind')) &
      window.Node.DOCUMENT_POSITION_FOLLOWING,
  );
  const writes = globalThis.__fixture.saves.length;
  await choose('area-purpose', 'green_manure');
  assert.equal(document.getElementById('area-kind'), null);
  assert.equal(canvasProps().plan.areas[0].kind, 'broadcast');
  assert.equal(
    [...document.getElementById('area-purpose').options].find((option) => option.value === 'green_manure').textContent,
    'Green manure',
  );
  assert.equal(document.body.textContent.includes('(sovescio)'), false);
  assert.equal(globalThis.__fixture.saves.length, writes, 'density must be supplied before saving broadcast sowing');
  await type('broadcast-density', '5');
  const broadcast = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(broadcast.id, initial.id);
  assert.equal(broadcast.widthCm, initial.widthCm);
  assert.deepEqual(broadcast.mulch, initial.mulch);
  assert.equal(broadcast.purpose, 'green_manure');
  await choose('area-purpose', 'crop');
  assert.equal(document.getElementById('area-kind').value, 'broadcast');
  await choose('area-kind', 'rows');
  const rows = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(rows.kind, 'rows');
  assert.equal(rows.purpose, 'crop');
  assert.equal(rows.mulch.length, 1);
});

test('plant selection chooses a crop first, filters optional cultivars and clears the cultivar when crops change', async () => {
  await openBed();
  await click('Add area');
  const catalogue = globalThis.__fixture.catalogue;
  catalogue.crops.push({ ...catalogue.crops[0], id: 'type-b', name: 'Type B' });
  const cultivar = {
    notes: '',
    version: 2,
    plantSpacingCm: 20,
    rowSpacingCm: null,
    borderDistanceCm: null,
    livingMulchEnabled: null,
  };
  catalogue.cultivars = [
    { ...cultivar, id: 'var-a', cropId: 'type-a', name: 'Early A' },
    { ...cultivar, id: 'var-b', cropId: 'type-b', name: 'Early B' },
  ];
  await readCatalogueAgain();
  await pickCultivar('planting-cultivar', 'Early A');
  let saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.pattern.crop.id, 'type-a');
  assert.equal(saved.pattern.crop.cultivarId, 'var-a');
  assert.equal(saved.pattern.plantSpacingCm, 20);
  await pickCrop('planting-crop', 'Type B');
  saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.pattern.crop.id, 'type-b');
  assert.equal(saved.pattern.crop.cultivarId, undefined);
  await pickCultivar('planting-cultivar', 'Early B');
  catalogue.cultivars = catalogue.cultivars.filter((item) => item.id !== 'var-b');
  await readCatalogueAgain();
  assert.equal(document.getElementById('planting-crop').value, 'Type B');
  assert.equal(
    document.getElementById('planting-cultivar').selectedOptions[0].textContent,
    'Early B (saved reference)',
  );
  await pickCrop('planting-crop', 'Type A');
  await choose('area-kind', 'broadcast');
  await pickCrop('broadcast-crop', 'Type A');
  await pickCultivar('broadcast-cultivar', 'Early A');
  await type('broadcast-density', '5');
  saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.sowing.kind, 'crop');
  assert.equal(saved.sowing.crop.id, 'type-a');
  assert.equal(saved.sowing.crop.cultivarId, 'var-a');
  await pickCultivar('broadcast-cultivar', 'Unspecified cultivar');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].sowing.crop.cultivarId, undefined);
});

test('a sown crop takes a format, which changes the crop alone; a seed mixture has none', async () => {
  await openBed();
  await click('Add area');
  const { catalogue } = globalThis.__fixture;
  catalogue.crops = catalogue.crops.map((crop) => ({ ...crop, formats: ['F1', 'Organic'] }));
  await readCatalogueAgain();
  await choose('area-kind', 'broadcast');
  await type('broadcast-density', '5');
  const formats = () => document.getElementById('broadcast-format');
  assert.deepEqual(
    [...formats().options].map((option) => option.textContent),
    ['Unspecified format', 'F1', 'Organic'],
  );
  await choose('broadcast-format', 'Organic');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.deepEqual([saved.sowing.kind, saved.sowing.crop.format, saved.density], ['crop', 'Organic', 5]);
  await choose('broadcast-format', '');
  assert.equal('format' in globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].sowing.crop, false);
  await choose('area-purpose', 'green_manure');
  assert.ok(document.getElementById('seed-mixture'));
  assert.equal(formats(), null);
});

test('green manure offers seed mixtures only, and does not fall back to a crop when no mixtures exist', async () => {
  await openBed();
  await click('Add area');
  await choose('area-purpose', 'green_manure');
  assert.equal(document.getElementById('seed-mixture').value, 'default-mix');
  for (const id of ['planting-crop', 'broadcast-crop', 'broadcast-material', 'area-kind'])
    assert.equal(document.getElementById(id), null);
  await type('broadcast-density', '10');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].sowing.kind, 'mixture');
  await choose('area-purpose', 'crop');
  await type('broadcast-density', '10');
  globalThis.__fixture.seedMixtures.length = 0;
  await readCatalogueAgain();
  const writes = globalThis.__fixture.saves.length;
  await choose('area-purpose', 'green_manure');
  await type('broadcast-density', '10');
  assert.equal(document.getElementById('seed-mixture').value, '');
  assert.match(document.body.textContent, /No seed mixtures are available/);
  assert.equal(globalThis.__fixture.saves.length, writes);
  assert.equal(document.getElementById('broadcast-crop'), null);
});

test('Harvest crop shows crop and optional cultivar only; mixtures remain exclusive to Green manure', async () => {
  await openBed();
  await click('Add area');
  assert.ok(document.getElementById('planting-crop'));
  assert.equal(document.getElementById('seed-mixture'), null);
  await choose('area-kind', 'broadcast');
  assert.ok(document.getElementById('broadcast-crop'));
  assert.equal(document.getElementById('broadcast-material'), null);
  assert.equal(document.getElementById('seed-mixture'), null);
  await type('broadcast-density', '5');
  await click('Add mulch layer');
  await choose('area-purpose', 'green_manure');
  await type('broadcast-density', '10');
  const mixture = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(mixture.sowing.kind, 'mixture');
  assert.ok(document.getElementById('seed-mixture'));
  const writes = globalThis.__fixture.saves.length;
  await choose('area-purpose', 'crop');
  assert.equal(document.getElementById('seed-mixture'), null);
  assert.equal(document.getElementById('broadcast-material'), null);
  assert.ok(document.getElementById('broadcast-crop'));
  assert.equal(document.getElementById('broadcast-density').value, '');
  assert.equal(globalThis.__fixture.saves.length, writes);
  await type('broadcast-density', '6');
  const crop = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(crop.purpose, 'crop');
  assert.equal(crop.sowing.kind, 'crop');
  assert.equal(crop.id, mixture.id);
  assert.deepEqual(crop.mulch, mixture.mulch);
});

test('area names follow crop, optional cultivar and seed mixture selections without a name field', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ name: 'Old custom name' })) });
  await selectArea();
  const fixture = globalThis.__fixture,
    catalogue = fixture.catalogue;
  catalogue.crops.push({ ...catalogue.crops[0], id: 'type-b', name: 'Type B' });
  catalogue.cultivars = [
    {
      id: 'var-a',
      cropId: 'type-a',
      name: 'Early A',
      notes: '',
      version: 1,
      plantSpacingCm: null,
      rowSpacingCm: null,
      borderDistanceCm: null,
      livingMulchEnabled: null,
    },
  ];
  fixture.seedMixtures.push({ ...fixture.seedMixtures[0], id: 'second-mix', name: 'Second mixture' });
  await readCatalogueAgain();
  await click('Focus area');
  assert.equal(document.getElementById('area-name'), null);
  assert.match(document.getElementById('selected-area-name').textContent, /Type A/);
  await pickCultivar('planting-cultivar', 'Early A');
  assert.match(document.getElementById('selected-area-name').textContent, /Early A/);
  await pickCultivar('planting-cultivar', 'Unspecified cultivar');
  assert.match(document.getElementById('selected-area-name').textContent, /Type A/);
  await pickCrop('planting-crop', 'Type B');
  assert.match(document.getElementById('selected-area-name').textContent, /Type B/);
  await choose('area-purpose', 'green_manure');
  await type('broadcast-density', '10');
  assert.match(document.getElementById('selected-area-name').textContent, /Demo mixture/);
  await choose('seed-mixture', 'second-mix');
  assert.match(document.getElementById('selected-area-name').textContent, /Second mixture/);
  assert.equal(document.getElementById('area-name'), null);
  await click('Fit bed');
  assert.match(document.getElementById('selected-area-name').textContent, /Second mixture/);
  assert.ok(!document.body.textContent.includes('Old custom name'));
  await click('Summary');
  assert.match(document.body.textContent, /Second mixture/);
  await click('Back to garden');
  await click('Edit bed');
  await selectArea();
  await click('Focus area');
  assert.match(document.getElementById('selected-area-name').textContent, /Second mixture/);
});

test('the cultivar field plants a cultivar in rows, broadcast crops and a mixed-row component', async () => {
  const cropA = { ...snapshot, version: 1, notes: '', familyId: 'family-a' };
  const cropB = { ...cropA, id: 'type-b', name: 'Chard', familyId: 'family-b' };
  const cultivar = {
    id: 'var-b',
    cropId: cropB.id,
    name: 'Émeraude',
    version: 1,
    notes: '',
    plantSpacingCm: 20,
    rowSpacingCm: null,
    borderDistanceCm: null,
    livingMulchEnabled: null,
  };
  const catalogue = {
    crops: [cropA, cropB],
    cultivars: [cultivar],
    rules: [],
    families: [
      { id: 'family-a', name: 'Family A' },
      { id: 'family-b', name: 'Family B' },
    ],
  };
  await openBed({ ...bed, areaPlan: patternPlan(patternArea('single')) }, { catalogue });
  await pickCrop('planting-crop', cropB.name);
  await pickCultivar('planting-cultivar', cultivar.name);
  assert.equal(canvasProps().plan.areas[0].pattern.crop.id, cropB.id);
  assert.equal(canvasProps().plan.areas[0].pattern.crop.cultivarId, cultivar.id);
  await choose('area-kind', 'broadcast');
  await type('broadcast-density', '5');
  await pickCrop('broadcast-crop', cropA.name);
  await pickCrop('broadcast-crop', cropB.name);
  await pickCultivar('broadcast-cultivar', cultivar.name);
  assert.equal(canvasProps().plan.areas[0].sowing.crop.cultivarId, cultivar.id);
  await choose('area-kind', 'rows');
  await choose('row-pattern', 'alternating');
  const component = canvasProps().plan.areas[0].pattern.components[1];
  await pickCrop(`pattern-${component.id}-crop`, cropB.name);
  await pickCultivar(`pattern-${component.id}-cultivar`, cultivar.name);
  assert.equal(canvasProps().plan.areas[0].pattern.components[1].crop.cultivarId, cultivar.id);
});

test('removing a seed mixture keeps its saved plan reference visible without editing the bed', async () => {
  await openBed();
  await click('Add area');
  await choose('area-purpose', 'green_manure');
  await type('broadcast-density', '5');
  const before = structuredClone(canvasProps().plan),
    count = globalThis.__fixture.saves.length;
  globalThis.__fixture.seedMixtures = [];
  await readCatalogueAgain();
  assert.equal(document.getElementById('seed-mixture').value, 'default-mix');
  assert.match(document.getElementById('seed-mixture').textContent, /Demo mixture \(saved reference\)/);
  assert.doesNotMatch(document.body.textContent, /No seed mixtures are available/);
  assert.deepEqual(canvasProps().plan, before);
  assert.equal(globalThis.__fixture.saves.length, count);
});

// A bed open on a new area, whose crop keeps its plants 15 cm from the border.
async function addArea() {
  await openBed();
  await click('Add area');
}

const clearance = (side) => document.getElementById(`plant-clearance-${side}`).value;
const actualGap = (side) => document.getElementById(`plant-clearance-${side}-actual`).textContent;

// The clearances of the area as they were last saved.
const savedClearances = () => globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].clearancesCm;

test('a new area starts with the border distance of its crop as its plant clearance and its actual gap', async () => {
  await addArea();
  assert.equal(clearance('left'), '15');
  assert.equal(actualGap('left'), 'Actual: 15 cm');
  assert.match(document.body.textContent, /Area position & size/);
});

test('a plant clearance typed is saved at once and shown in the actual gaps', async () => {
  await addArea();
  await type('plant-clearance-left', '50');
  assert.deepEqual(savedClearances(), { left: 50 });
  assert.equal(actualGap('left'), 'Actual: 50 cm');
  assert.equal(actualGap('right'), 'Actual: 15 cm');
  assert.match(document.body.textContent, /Row gaps reach 35 cm/);
});

test('Undo takes a plant clearance back, and Redo sets it again', async () => {
  await addArea();
  await type('plant-clearance-left', '50');
  await click('Undo');
  assert.equal(clearance('left'), '15');
  await click('Redo');
  assert.equal(clearance('left'), '50');
});

test('a plant clearance below the crop distance is saved and shown too, down to the edge itself', async () => {
  await addArea();
  // Below the crop's 15 cm, down to the edge itself.
  for (const cm of [10, 0]) {
    await type('plant-clearance-left', String(cm));
    assert.deepEqual(savedClearances(), { left: cm });
    assert.equal(clearance('left'), String(cm));
    assert.equal(actualGap('left'), `Actual: ${cm} cm`);
  }
});

test('an emptied plant clearance takes the crop distance back, and shows it once the field is left', async () => {
  await addArea();
  await type('plant-clearance-left', '0');
  // An emptied field takes the crop's distance back, and shows it once it is left.
  await typeIn('plant-clearance-left', '');
  assert.equal(clearance('left'), '');
  assert.equal(savedClearances(), undefined);
  await leaveField();
  assert.equal(clearance('left'), '15');
});

test('a plant clearance off the 5 cm grid is not saved and says why', async () => {
  await addArea();
  const before = globalThis.__fixture.saves.length;
  await type('plant-clearance-left', '7');
  assert.equal(globalThis.__fixture.saves.length, before);
  assert.match(document.body.textContent, /multiples of 5 cm, from 0 up/);
});

test('the way back to the garden stops at a plant clearance off the grid', async () => {
  await addArea();
  await type('plant-clearance-left', '7');
  await click('Back to garden');
  assert.ok(button('Keep editing'));
});

test('Reset clearances puts the crop distance back, over a saved clearance and over a refused one', async () => {
  await addArea();
  await type('plant-clearance-left', '50');
  await type('plant-clearance-left', '7');
  await click('Reset clearances');
  assert.equal(clearance('left'), '15');
  assert.equal(savedClearances(), undefined);
  assert.equal(actualGap('left'), 'Actual: 15 cm');
});

test('minimums follow bed edges through row direction changes; summaries and reference refresh use the same saved overrides', async () => {
  await openBed();
  await click('Add area');
  await type('plant-clearance-left', '50');
  await type('plant-clearance-top', '30');
  await type('plant-clearance-bottom', '20');
  const before = structuredClone(canvasProps().plan.areas[0].clearancesCm);
  await choose('planting-area-direction', 'width');
  assert.deepEqual(canvasProps().plan.areas[0].clearancesCm, before);
  assert.equal(document.getElementById('plant-clearance-left-actual').textContent, 'Actual: 50 cm');
  await readCatalogueAgain();
  assert.deepEqual(canvasProps().plan.areas[0].clearancesCm, before);
  await click('Summary');
  assert.match(document.body.textContent, /Actual clearances:/);
  assert.match(document.body.textContent, /left 50 cm/);
  assert.match(document.body.textContent, /4 plants/);
});

test('choosing a crop with a larger border distance keeps the chosen clearances and saves them', async () => {
  const catalogue = {
    families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
    rules: [],
    crops: [
      {
        id: 'type-a',
        familyId: 'family-a',
        name: 'Type A',
        notes: '',
        version: 1,
        plantSpacingCm: 30,
        rowSpacingCm: 40,
        borderDistanceCm: 15,
      },
      {
        id: 'type-b',
        familyId: 'family-a',
        name: 'Type B',
        notes: '',
        version: 1,
        plantSpacingCm: 30,
        rowSpacingCm: 40,
        borderDistanceCm: 35,
      },
    ],
  };
  await openBed(bed, { catalogue });
  await click('Add area');
  await type('plant-clearance-top', '20');
  await pickCrop('planting-crop', 'Type B');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.deepEqual([saved.pattern.crop.id, saved.clearancesCm], ['type-b', { top: 20 }]);
  assert.equal(document.getElementById('plant-clearance-top').value, '20');
  assert.equal(document.getElementById('plant-clearance-left').value, '35');
  await click('Reset clearances');
  assert.equal(document.getElementById('plant-clearance-top').value, '35');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.crop.id, 'type-b');
});

test('a missing saved seed mixture appears once in the fallback options', async () => {
  const saved = broadcast();
  await openBed({ ...bed, areaPlan: areaPlan(saved) }, { seedMixtures: [] });
  assert.equal(
    [...document.getElementById('seed-mixture').options].filter((option) => option.value === saved.sowing.mixture.id)
      .length,
    1,
  );
});

test('a seed mixture naming a crop the catalogue no longer has is refused with its reason', async () => {
  const mixture = (id, cropId) => ({
    id,
    name: id,
    notes: '',
    version: 1,
    components: [{ cropId, cultivarId: null, percentage: 100 }],
  });
  await openBed(bed, { seedMixtures: [mixture('default-mix', 'type-a'), mixture('old-mix', 'removed-crop')] });
  await click('Add area');
  await choose('area-purpose', 'green_manure');
  assert.equal(document.getElementById('seed-mixture').value, 'default-mix');
  await choose('seed-mixture', 'old-mix');
  assert.match(document.body.textContent, /This mixture contains an unavailable crop or cultivar/);
  assert.equal(canvasProps().plan.areas[0].sowing.mixture.id, 'default-mix');
});

test('another crop picked for a harvested area is drawn and saved with all its plants', async () => {
  const harvested = rows({ crop: { ...snapshot, id: 'old', name: 'Old crop' }, occupiedPlantPositions: [] });
  await openBed({ ...bed, areaPlan: areaPlan(harvested) });
  assert.match(document.body.textContent, /Area 1 · Unplanted/);
  await pickCrop('planting-crop', 'Type A');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.pattern.crop.id, 'type-a');
  assert.equal(saved.occupiedPlantPositions, undefined);
  assert.match(document.body.textContent, /Area 1 · Type A/);
});
