import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, bed, rows } from '../../support/fixtures/areas.mjs';
import { chips, mulchArea, straw } from '../../support/fixtures/mulch.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/mulch.ts', 'mulch-plans');
after(cleanupModules);

test('malformed layers and snapshots are refused, and an area holds 8 layers at most', () => {
  const invalid = [
    [null],
    [{ id: 'a', material: { ...chips, version: 0 } }],
    [{ id: 'a', material: { ...chips, notes: 'x'.repeat(2001) } }],
    [
      { id: 'a', material: chips },
      { id: 'a', material: chips },
    ],
  ];
  for (const layers of invalid) assert.ok(model.validateMulchLayers(layers, new Set()), JSON.stringify(layers));
  assert.equal(model.validateMulchLayers(mulchArea().mulch, new Set()), null);
  const layers = (count) => Array.from({ length: count }, (_, index) => ({ id: `l-${index}`, material: chips }));
  assert.equal(model.validateAreaPlan(areaPlan(rows({ mulch: layers(8) })), bed), null);
  assert.deepEqual(model.validateAreaPlan(areaPlan(rows({ mulch: layers(9) })), bed), {
    key: 'planting.validation.layerLimit',
  });
});

test('the top layer gives an area its colour', () => {
  const areas = [mulchArea()],
    fills = [];
  const context = {
    set fillStyle(value) {
      fills.push(value);
    },
    fillRect() {},
    beginPath() {},
    moveTo() {},
    arc() {},
    fill() {},
  };
  assert.equal(areas[0].mulch.at(-1).material.name, 'Wood chips');
  model.paintMulch(context, areas, []);
  assert.deepEqual(fills, [model.mulchColor(areas[0].mulch.at(-1).material.id)]);
});

test('mulch rendering punches a union of physical 5 cm circles after all area fills, including edge plants', () => {
  const fills = [],
    arcs = [],
    order = [];
  const context = {
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    fillRect(...bounds) {
      fills.push({ bounds, color: this.fillStyle, operation: this.globalCompositeOperation });
      order.push('area');
    },
    beginPath() {
      order.push('path');
    },
    moveTo() {},
    arc(...values) {
      arcs.push(values);
    },
    fill(...args) {
      order.push('clearance');
      assert.equal(this.globalCompositeOperation, 'destination-out');
      assert.equal(args.length, 0);
    },
  };
  const areas = [mulchArea({ widthCm: 50 }), mulchArea({ id: 'other', xCm: 50, widthCm: 50 })];
  const points = [
    { xCm: 48, yCm: 20 },
    { xCm: 52, yCm: 20 },
    { xCm: -2, yCm: 30 },
  ];
  model.paintMulch(context, areas, points);
  assert.deepEqual(order, ['area', 'area', 'path', 'clearance']);
  assert.ok(fills.every((fill) => fill.operation === 'source-over' && fill.color === model.mulchColor(chips.id)));
  assert.deepEqual(
    arcs.map((arc) => arc.slice(0, 3)),
    points.map((point) => [point.xCm, point.yCm, 5]),
  );
  assert.equal(context.globalCompositeOperation, 'source-over');
});

test('a mulch surface is drawn at the screen resolution of the whole bed', () => {
  const previousDocument = globalThis.document,
    previousWindow = globalThis.window,
    transforms = [];
  const context = {
    scale(...values) {
      transforms.push(['scale', ...values]);
    },
    translate(...values) {
      transforms.push(['translate', ...values]);
    },
    fillRect() {},
    beginPath() {},
    moveTo() {},
    arc() {},
    fill() {},
  };
  const surface = { width: 0, height: 0, getContext: () => context };
  globalThis.document = { createElement: () => surface };
  globalThis.window = { devicePixelRatio: 2 };
  try {
    model.createMulchSurface([mulchArea()], [], {
      bed: { widthCm: 10, lengthCm: 20 },
      pixelsPerCm: 30,
    });
    assert.equal(surface.width, 600);
    assert.equal(surface.height, 1200);
    assert.deepEqual(transforms, [['scale', 60, 60]]);
  } finally {
    globalThis.document = previousDocument;
    globalThis.window = previousWindow;
  }
});

test('a living mulch name cuts only the part that is too long, and marks only that part with "…"', () => {
  const crop = (name) => ({ id: 'crop', name, version: 1, livingMulchEnabled: true });
  const named = (cropName, cultivarName) =>
    model
      .livingMulchTypes(
        {
          plants: [crop(cropName)],
          cultivars: [{ id: 'cv', cropId: 'crop', name: cultivarName, version: 1 }],
          families: [],
          rules: [],
        },
        [{ id: 'living', code: 'living' }],
      )
      .find((material) => material.cultivarId === 'cv').name;
  const short = named('Clover', 'v'.repeat(150));
  assert.ok(short.startsWith('Clover · v'), short);
  assert.equal(short.length, 100);
  const long = named('c'.repeat(150), 'White');
  assert.ok(long.endsWith('… · White'), long);
  assert.equal(long.length, 100);
  assert.equal(named('Clover', 'White'), 'Clover · White');
});

const red = { todo: 'red: the mulch rules in the domain (Stage 6)' };

test('the materials a catalogue offers, by id, and none without a catalogue', red, () => {
  const offered = model.availableMaterials({ isAdmin: false, types: [straw, chips] });
  assert.deepEqual([...offered.keys()], [straw.id, chips.id]);
  assert.equal(offered.get(chips.id), chips);
  assert.equal(model.availableMaterials(null).size, 0);
});

test("a layer takes the catalogue's settings for its material only while they differ", red, () => {
  const current = { ...straw, estimateMode: 'bulk', defaultDepthCm: 6, version: 2 };
  const old = { id: 'layer', material: straw, depthCm: 3, weightPerUnit: 90 };
  assert.deepEqual(model.catalogueLayerUpdate(old, current), {
    id: 'layer',
    material: { ...straw, estimateMode: 'bulk', defaultDepthCm: 6 },
    depthCm: 3,
    weightPerUnit: 90,
  });
  const taken = { id: 'layer', material: { ...straw, estimateMode: 'bulk', defaultDepthCm: 6 } };
  assert.equal(model.catalogueLayerUpdate(taken, current), null, 'the settings are already the catalogue’s');
  assert.equal(model.catalogueLayerUpdate(old, undefined), null, 'the material left the catalogue');
  assert.equal(model.catalogueLayerUpdate({ id: 'layer', material: { ...straw, cropId: 'type-a' } }, current), null);
  const sheet = model.catalogueLayerUpdate(old, { ...straw, estimateMode: 'sheet' });
  assert.deepEqual(
    sheet,
    { id: 'layer', material: { ...straw, estimateMode: 'sheet' } },
    'a sheet keeps no depth, nor a bulk weight',
  );
});
