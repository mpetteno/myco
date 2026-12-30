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

test('areas share their mulch when all have the same materials in the same order and amounts', () => {
  const area = (...layers) => ({
    mulch: layers.map((layer, index) => ({ id: `${Math.random()}-${index}`, ...layer })),
  });
  const [ofStraw, ofChips] = [{ material: straw }, { material: chips }];
  assert.equal(model.sharedMulch([area(ofStraw, ofChips), area(ofStraw, ofChips)]), true);
  assert.equal(model.sharedMulch([area(ofStraw), area({ material: { ...straw, name: 'Hay', version: 9 } })]), true);
  for (const areas of [
    [],
    [area(ofStraw)],
    [area(), area()],
    [area(ofStraw), area()],
    [area(ofStraw, ofChips), area(ofChips, ofStraw)],
    [area({ ...ofStraw, depthCm: 5 }), area({ ...ofStraw, depthCm: 8 })],
  ])
    assert.equal(model.sharedMulch(areas), false, JSON.stringify(areas));
});

test("a garden's mulch is listed by type, with the beds that have it all over and the areas of the others", () => {
  const area = (...materials) => ({ mulch: materials.map((material, index) => ({ id: `layer-${index}`, material })) });
  const newer = { ...straw, version: straw.version + 1 };
  const beds = [
    { id: 'a', name: 'Bed A', areas: [area(straw), area(straw, chips)] },
    { id: 'b', name: 'Bed B', areas: [area(), area(newer), area(newer)] },
    { id: 'c', name: 'Bed C', areas: [area()] },
  ];
  assert.deepEqual(model.bedsByMulch(beds), [
    {
      material: newer,
      wholeBeds: [{ id: 'a', name: 'Bed A' }],
      partlyIn: [{ id: 'b', name: 'Bed B', numbers: [2, 3] }],
    },
    { material: chips, wholeBeds: [], partlyIn: [{ id: 'a', name: 'Bed A', numbers: [2] }] },
  ]);
});

const material = (name, values = {}) => ({ id: `mulch-${name}`, name, notes: '', version: 1, ...values });
const laid = (...materials) => materials.map((item, index) => ({ id: `layer-${index}`, material: item }));

test('a material has the colour of its look, whatever its name says', () => {
  const color = (name, look, values) => model.mulchColor(material(name, values), look);
  const chosen = model.mulchLooks.filter((look) => look !== 'other');
  assert.deepEqual(chosen, ['straw', 'hay', 'leaves', 'bark', 'cardboard', 'compost', 'grass', 'fabric']);
  assert.equal(new Set(chosen.map((look) => color('Mulch', look))).size, chosen.length, 'no two look the same');
  assert.equal(color('Straw', 'straw'), color('Golden cover', 'straw'), 'a new name keeps the colour');
  assert.notEqual(color('Straw', 'straw'), color('Straw', 'hay'), 'a new look changes it');
  assert.equal(color('Woven sheet', 'fabric'), color('Landscape fabric', 'fabric', { categoryCode: 'synthetic' }));
});

test('a material whose look is other, or unknown, has a colour of its own, always the same', () => {
  const color = (name, look, values) => model.mulchColor(material(name, values), look);
  const others = new Set(
    ['Wood chips', 'Pine needles', 'Wool', 'Hulls', 'Sawdust', 'Shells'].map((name) => color(name)),
  );
  for (const other of others) assert.match(other, /^#[0-9a-f]{6}$/);
  assert.ok(others.size > 1, 'materials are told apart');
  const known = model.mulchLooks.filter((look) => look !== 'other').map((look) => color('Mulch', look));
  assert.ok(
    known.every((item) => !others.has(item)),
    'none is the colour of a look',
  );
  assert.equal(color('Wood chips'), color('Wood chips', 'other'));
  assert.equal(color('Wood chips'), color('Renamed', 'other', { id: 'mulch-Wood chips' }), 'the id decides');
  // Neither the name nor the category stands in for a look that was not chosen.
  assert.equal(color('Straw'), color('x', 'other', { id: 'mulch-Straw' }));
  assert.notEqual(color('Straw'), color('Straw', 'straw'));
  assert.notEqual(color('Woven sheet', 'other', { categoryCode: 'synthetic' }), color('Woven sheet', 'fabric'));
});

test('what a material is comes before its look: a living mulch, the cuttings of a green manure, compost', () => {
  const color = (name, look, values) => model.mulchColor(material(name, values), look);
  assert.equal(
    color('Clover', 'straw', { categoryCode: 'living' }),
    color('Vetch', 'hay', { id: 'living:crop:vetch' }),
  );
  assert.equal(color('My own', 'straw', { role: 'compost' }), color('Compost', 'compost'));
  const cuttings = color('Cuttings', 'straw', { role: 'green_manure_cuttings' });
  assert.equal(cuttings, color('Cuttings', 'other', { role: 'green_manure_cuttings' }));
  assert.notEqual(cuttings, color('Cuttings', 'straw'));
  assert.notEqual(cuttings, color('Clover', 'other', { categoryCode: 'living' }));
});

test('a look says what a material is like unless it is a living mulch, cuttings of a green manure or compost', () => {
  assert.equal(model.knownByLook(material('Straw')), true);
  assert.equal(model.knownByLook(material('Woven sheet', { categoryCode: 'synthetic' })), true);
  assert.equal(model.knownByLook(material('Clover', { categoryCode: 'living' })), false);
  assert.equal(model.knownByLook(material('Vetch', { id: 'living:crop:vetch' })), false);
  assert.equal(model.knownByLook(material('My own', { role: 'compost' })), false);
  assert.equal(model.knownByLook(material('Cuttings', { role: 'green_manure_cuttings' })), false);
});

test('an area has four fifths of the colour of its top layer and one of the layer under it', () => {
  const [top, under, bottom] = ['Leaves', 'Straw', 'Compost'].map((name) => material(name));
  const looks = new Map([
    [top.id, 'leaves'],
    [under.id, 'straw'],
    [bottom.id, 'compost'],
  ]);
  const colorOf = (item) => model.mulchColor(item, looks.get(item.id));
  const channels = (color) => [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));
  const [over, below] = [top, under].map((item) => channels(colorOf(item)));
  const mixed = model.layeredMulchColor(laid(under, top), looks);
  assert.deepEqual(
    channels(mixed),
    over.map((channel, index) => Math.round(channel * 0.8 + below[index] * 0.2)),
  );
  assert.equal(model.layeredMulchColor(laid(bottom, under, top), looks), mixed, 'the layers further down do not show');
  assert.notEqual(model.layeredMulchColor(laid(top, under), looks), mixed, 'the order counts');
  assert.equal(model.layeredMulchColor(laid(top), looks), colorOf(top));
  assert.equal(model.layeredMulchColor(laid(top, top), looks), colorOf(top));
  assert.equal(model.layeredMulchColor([], looks), undefined);
});

test('a layer is drawn by the look the catalogue gives its material now', () => {
  const [top] = laid({ ...material('Straw'), look: 'bark' });
  const { id } = top.material;
  assert.equal(
    model.layeredMulchColor([top], new Map([[id, 'straw']])),
    model.mulchColor(top.material, 'straw'),
    'a look the copy of a material carries is not read',
  );
  assert.equal(
    model.layeredMulchColor([top], new Map([[id, 'hay']])),
    model.mulchColor(top.material, 'hay'),
    'a look changed in the catalogue changes the drawing',
  );
});

test('a layer whose material the catalogue gives no look is drawn as other', () => {
  const [top] = laid({ ...material('Straw'), look: 'bark' });
  const other = model.mulchColor(top.material, 'other');
  assert.equal(model.layeredMulchColor([top], new Map()), other, 'the catalogue is not read yet');
  assert.equal(model.layeredMulchColor([top], new Map([['another', 'hay']])), other, 'the material left the catalogue');
});

test('the looks of the catalogue are those of its saved materials', () => {
  const types = [
    { ...material('Straw'), look: 'straw' },
    { ...material('Wood chips'), look: 'other' },
    material('Clover', { id: 'living:crop:clover' }),
  ];
  assert.deepEqual(
    [...model.materialLooks({ types })],
    [
      ['mulch-Straw', 'straw'],
      ['mulch-Wood chips', 'other'],
    ],
  );
});

test('the copy of a material a layer keeps has no look', () => {
  const saved = { ...material('Straw'), look: 'straw' };
  const copied = model.snapshotMulchMaterial({ ...saved, estimateMode: 'bulk', defaultDepthCm: 5 });
  assert.deepEqual(copied, { ...material('Straw'), estimateMode: 'bulk', defaultDepthCm: 5 });
  assert.equal('look' in copied, false);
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
  const looks = new Map([[straw.id, 'straw']]);
  model.paintMulch(context, areas, points, looks);
  assert.deepEqual(order, ['area', 'area', 'path', 'clearance']);
  const color = model.layeredMulchColor(areas[0].mulch, looks);
  assert.notEqual(color, model.layeredMulchColor(areas[0].mulch, new Map()), 'the looks reach the fill');
  assert.ok(fills.every((fill) => fill.operation === 'source-over' && fill.color === color));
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
      looks: new Map(),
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
          crops: [crop(cropName)],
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

test('the materials a catalogue offers, by id, and none without a catalogue', () => {
  const offered = model.availableMaterials({ types: [straw, chips] });
  assert.deepEqual([...offered.keys()], [straw.id, chips.id]);
  assert.equal(offered.get(chips.id), chips);
  assert.equal(model.availableMaterials(null).size, 0);
});

test("a layer takes the catalogue's settings for its material only while they differ", () => {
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

const lay = (layers, laid, present = 'keep') => model.withLaidMulch(layers, { layers: laid, present });
const shown = (layers) => layers.map(({ material, depthCm }) => [material.name, depthCm].filter(Boolean));

test('layers laid on an area go on top of its mulch in their order, or in its place', () => {
  const [ofStraw, ofChips] = [{ material: straw, depthCm: 3 }, { material: chips }];
  assert.deepEqual(shown(lay([], [ofStraw, ofChips])), [['Straw', 3], ['Wood chips']]);
  assert.notEqual(lay([], [ofStraw])[0].id, lay([], [ofStraw])[0].id, 'every area has layers of its own');
  const card = { id: 'card', material: { ...chips, id: 'card', name: 'Cardboard' } };
  const onTop = lay([card], [ofStraw, ofChips]);
  assert.equal(onTop[0], card);
  assert.deepEqual(shown(onTop), [['Cardboard'], ['Straw', 3], ['Wood chips']]);
  assert.deepEqual(shown(lay([card], [ofStraw, ofChips], 'replace')), [['Straw', 3], ['Wood chips']]);
});

test('a layer laid on one of its own material becomes one with it, and takes the new amounts', () => {
  const [first, second] = mulchArea().mulch;
  const deep = { material: chips, depthCm: 8 };
  assert.deepEqual(lay([first, second], [deep]), [first, { ...second, depthCm: 8 }]);
  assert.deepEqual(lay([first, second], [{ material: straw }, deep]), [first, { ...second, depthCm: 8 }]);
  assert.deepEqual(shown(lay([first, second], [deep, { material: straw }])), [['Straw'], ['Wood chips', 8], ['Straw']]);
  assert.deepEqual(shown(lay([first, second], [{ material: straw }])), [['Straw'], ['Wood chips'], ['Straw']]);
});

test('laying the mulch an area already has changes nothing', () => {
  const { mulch } = mulchArea();
  const same = [{ material: straw }, { material: chips }];
  assert.equal(lay(mulch, same), mulch);
  assert.equal(lay(mulch, same, 'replace'), mulch);
  assert.equal(lay(mulch, [{ material: straw }], 'replace')[0], mulch[0], 'the other layer goes');
});

test('an area with 8 layers takes another only in their place', () => {
  const full = Array.from({ length: 8 }, (_, index) => ({ id: `l-${index}`, material: chips }));
  assert.equal(lay(full, [{ material: straw }]), null);
  assert.equal(lay(full, [{ material: straw }], 'replace').length, 1);
});

test('an amount of its own is set on a layer and taken away', () => {
  const [layer] = mulchArea().mulch;
  const deep = model.withMeasurement(layer, 'depthCm', 8);
  assert.deepEqual(deep, { ...layer, depthCm: 8 });
  assert.deepEqual(model.withMeasurement(deep, 'depthCm', undefined), layer);
  assert.equal(model.withMeasurement(layer, 'weightPerUnit', undefined), layer);
});
