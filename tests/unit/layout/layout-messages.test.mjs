/*
 * The layout's checks and edits say why they refuse as a message key with its values, never as
 * a sentence; a message may hold another, worded in the reader's language when it is shown.
 * The mulch of an area is its layers: there is no mulch plan of its own to build or check.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, bed, broadcast, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { chips, straw } from '../../support/fixtures/mulch.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/layout-messages-modules.ts', 'layout-messages');

after(cleanupModules);

const italian = () => model.createI18n('it').t;

// The crop of the fixtures' areas, as a message holds its name.
const typeA = { entity: 'crops', id: 'type-a', version: 1, name: 'Type A' };

// The refusal of rows that cannot fit with the rows asked for.
const fit = (count) => ({
  key: 'planting.validation.fit',
  values: { name: typeA, rows: { key: 'planting.validation.withRows', values: { count } } },
});

const layer = (id, material = chips) => ({ id, material: { ...material } });

test('a check refuses with a message key, and with values that may hold another message', () => {
  assert.deepEqual(model.validateAreaPlan(null, bed), { key: 'planting.validation.invalidPlan' });
  assert.deepEqual(model.validateAreaPlan(areaPlan(rows({ rowCount: 50 })), bed), fit(50));
  assert.equal(model.validateAreaPlan(areaPlan(rows()), bed), null);
  assert.deepEqual(model.previewPlan(areaPlan(rows({ rowCount: 50 })), bed).error, fit(50));
});

test('a refused resize and a refused split hold the message of what failed', () => {
  const source = { ...bed, areaPlan: areaPlan(rows({ crop: { ...rows().pattern.crop, borderDistanceCm: 15 } })) };
  assert.deepEqual(model.resizeBedContents(source, { ...source, widthCm: 30, lengthCm: 30 }).error, {
    key: 'planting.validation.resizeFit',
    values: { error: fit(2) },
  });
  // Split in two, each half is 25 cm along its rows: less than the two 15 cm borders.
  const plan = areaPlan(rows({ widthCm: 50, lengthCm: 40, rowDirection: 'width' }));
  assert.equal(model.validateAreaPlan(plan, bed), null);
  assert.deepEqual(model.splitPlanArea(plan, 'area-a', bed), {
    error: { key: 'planting.validation.splitFit', values: { error: fit(2) } },
  });
});

test('a message is worded in the reader language, the message it holds too', () => {
  assert.equal(
    model.messageText(model.english, fit(3)),
    'Area Type A: planting does not fit its minimum clearances and the 5 cm grid with 3 rows.',
  );
  assert.equal(
    model.messageText(italian(), fit(3)),
    'Area Type A: l’impianto non rispetta le distanze minime dai bordi e la griglia di 5 cm con 3 file.',
  );
  const named = ({ entity, id, name }) => (entity === 'crops' && id === 'type-a' ? 'Carciofo' : name);
  assert.equal(
    model.messageText(italian(), { key: 'planting.validation.resizeFit', values: { error: fit(3) } }, named),
    'Le aree richiedono più spazio per le piante e la griglia di 5 cm. Area Carciofo: l’impianto non rispetta le distanze minime dai bordi e la griglia di 5 cm con 3 file.',
  );
  assert.equal(
    model.messageText(model.english, { key: 'planting.validation.invalidPlan' }),
    model.english('planting.validation.invalidPlan'),
  );
});

test('a repository refuses with the check message, shown in the reader language with what it holds', () => {
  assert.equal(model.invalidError(null), null);
  const error = model.invalidError({ key: 'planting.validation.splitFit', values: { error: fit(2) } });
  assert.deepEqual([error.kind, error.messageKey], ['invalid', 'planting.validation.splitFit']);
  assert.match(model.errorText(error, italian()), /con 2 file\.$/);
  assert.match(error.message, /with 2 rows\.$/, 'the log reads English');
});

test('the layers of an area are checked with the messages of today', () => {
  const none = new Set();
  assert.equal(model.validateMulchLayers([layer('a'), layer('b', straw)], none), null);
  assert.deepEqual(model.validateMulchLayers([layer('a'), layer('a')], none), {
    key: 'planting.validation.chooseMulch',
  });
  assert.deepEqual(model.validateMulchLayers([layer('a')], new Set(['a'])), { key: 'planting.validation.layerIds' });
  // A layer's own problem is told before an id an earlier area took.
  assert.deepEqual(model.validateMulchLayers([layer('a'), layer('b', { ...chips, version: 0 })], new Set(['a'])), {
    key: 'planting.validation.chooseMulch',
  });
  assert.deepEqual(model.validateAreaPlan(areaPlan(rows({ mulch: [layer('a'), layer('a')] })), bed), {
    key: 'planting.validation.chooseMulch',
  });
  const second = rows({ id: 'area-b', yCm: 100, lengthCm: 100, mulch: [layer('a')] });
  assert.deepEqual(model.validateAreaPlan(areaPlan(rows({ lengthCm: 100, mulch: [layer('a')] }), second), bed), {
    key: 'planting.validation.layerIds',
  });
});

test('an area with mulch outside the bed is refused as an area outside the bed', () => {
  assert.deepEqual(model.validateAreaPlan(areaPlan(rows({ xCm: 50, mulch: [layer('a')] })), bed), {
    key: 'planting.validation.areaInside',
  });
});

test('mulch past the bed edge is refused where its own check stood: after its layers, before the rest of the plan', () => {
  const inside = { key: 'planting.validation.areaInside' };
  // Its sowing, a later area and a layer id an earlier area took are told after it.
  assert.deepEqual(
    model.validateAreaPlan(areaPlan(broadcast({ xCm: 50, density: 0, mulch: [layer('a')] })), bed),
    inside,
  );
  const later = unplanted({ id: 'area-b', prepared: true });
  assert.deepEqual(
    model.validateAreaPlan(areaPlan(unplanted({ prepared: true, xCm: 50, mulch: [layer('a')] }), later), bed),
    inside,
  );
  const first = unplanted({ prepared: true, widthCm: 50, lengthCm: 100, mulch: [layer('a')] });
  const past = unplanted({ id: 'area-b', prepared: true, yCm: 150, lengthCm: 100, mulch: [layer('a')] });
  assert.deepEqual(model.validateAreaPlan(areaPlan(first, past), bed), inside);
  // A layer's own problem is told first, and an area with no mulch waits for the plan's own check.
  const broken = unplanted({ prepared: true, xCm: 50, mulch: [layer('a', { ...chips, version: 0 })] });
  assert.deepEqual(model.validateAreaPlan(areaPlan(broken), bed), { key: 'planting.validation.chooseMulch' });
  assert.deepEqual(model.validateAreaPlan(areaPlan(broadcast({ xCm: 50, density: 0 })), bed), {
    key: 'planting.validation.density',
  });
});

test('the mulched areas of a plan are its areas with layers, in order', () => {
  const bare = rows({ widthCm: 50 });
  const covered = rows({ id: 'area-b', xCm: 50, widthCm: 50, mulch: [layer('a')] });
  assert.deepEqual(model.mulchedAreas(areaPlan(bare, covered)), [covered]);
  assert.deepEqual(model.mulchedAreas(undefined), []);
});

test('a bed resize gives the resized bed or the message of its refusal', () => {
  const source = { ...bed, xCm: 100, yCm: 100, areaPlan: areaPlan(rows()) };
  const neighbour = { ...bed, id: 'other', xCm: 200, yCm: 100 };
  const surroundings = { garden: { widthCm: 500, lengthCm: 500 }, beds: [source, neighbour] };
  assert.deepEqual(model.resizedBed(source, 'middle-right', { xCm: 210, yCm: 200 }, surroundings), {
    error: { key: 'editor.bedOverlap' },
  });
  const accepted = model.resizedBed(source, 'middle-right', { xCm: 190, yCm: 200 }, surroundings);
  assert.equal(accepted.bed.widthCm, 90);
  assert.equal(model.resizedBed(source, 'middle-right', { xCm: Number.NaN, yCm: 200 }, surroundings), null);
});

test('a garden edit refuses with a message, and needs no translator', () => {
  const document = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [], composters: [] };
  assert.deepEqual(model.editGarden(document, { kind: 'renamed', name: ' ' }, { newId: () => 'new' }), {
    error: { key: 'editor.gardenNameInvalid' },
  });
});
