/*
 * What the planting marks draw: the function their Konva shape calls runs on a
 * context that records every call.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { drawPlantingMarks } = await loadModule(
  'src/features/layout-editor/planting/utils/plantingMarksDrawing.ts',
  'planting-marks',
);

after(cleanupModules);

const pixelsPerCm = 2;

// Records each call as [name, ...args] and each property set as ['set', name, value].
function recorder() {
  const calls = [];
  const context = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args) =>
          calls.push([name, ...args]),
      set: (_, name, value) => calls.push(['set', name, value]) > 0,
    },
  );
  return { calls, context };
}

// Each crop's colour is named after it.
const cropColor = (crop) => `colour of ${crop.id}`;

function draw({ points, emptyPlaces, rowGuides, ...props }) {
  const { calls, context } = recorder();
  drawPlantingMarks(context, {
    dark: false,
    pixelsPerCm,
    cropColor,
    plants: { points, emptyPlaces, rowGuides },
    ...props,
  });
  return calls;
}

const point = (positionId, values = {}) => ({
  xCm: 10,
  yCm: 10,
  areaId: 'area-a',
  rowIndex: 0,
  positionId,
  crop: { id: 'leek' },
  ...values,
});

const arcs = (calls, radius) => calls.filter(([name, , , r]) => name === 'arc' && r === radius);

test('each plant is drawn as one circle', () => {
  const calls = draw({ points: [point('a'), point('b', { xCm: 40 }), point('c', { xCm: 70 })] });
  assert.equal(arcs(calls, 2.5 / pixelsPerCm).length, 3);
});

test('the plants of one crop are filled together, one fill per crop', () => {
  const points = [point('a'), point('b'), point('c', { crop: { id: 'kale' } })];
  const fills = draw({ points }).filter(([name]) => name === 'fill');
  assert.equal(fills.length, 2);
});

test('a place without a plant is a faint ring in the colour of its crop, not filled', () => {
  const calls = draw({ points: [point('a')], emptyPlaces: [point('b'), point('c')] });
  assert.equal(arcs(calls, 2.5 / pixelsPerCm).length, 3);
  const ring = calls.slice(
    calls.findIndex(([name]) => name === 'save'),
    calls.findIndex(([name]) => name === 'restore'),
  );
  assert.equal(arcs(ring, 2.5 / pixelsPerCm).length, 2);
  assert.equal(ring.filter(([name]) => name === 'stroke').length, 2, 'its edge and its colour');
  assert.equal(ring.findLast(([, property]) => property === 'strokeStyle')[2], 'colour of leek');
  assert.equal(ring.filter(([name]) => name === 'fill').length, 0);
  const [, , opacity] = ring.find(([, property]) => property === 'globalAlpha');
  assert.ok(opacity < 1);
});

test('the chosen positions of each area get a halo, and no other plant does', () => {
  const points = [point('a'), point('b'), point('a', { areaId: 'area-b' })];
  const calls = draw({ points, picked: new Map([['area-a', new Set(['a'])]]) });
  assert.equal(arcs(calls, 7 / pixelsPerCm).length, 1);
  const both = new Map([
    ['area-a', new Set(['b'])],
    ['area-b', new Set(['a'])],
  ]);
  assert.equal(arcs(draw({ points, picked: both }), 7 / pixelsPerCm).length, 2, 'in each area its own');
});

test('with no chosen positions nothing is stroked', () => {
  const calls = draw({ points: [point('a')], picked: new Map() });
  assert.equal(calls.filter(([name]) => name === 'stroke').length, 0);
});

test('with rows shown, each row of an area gets one dashed line from its first plant to its last', () => {
  const points = [point('a'), point('b', { xCm: 40 }), point('c', { rowIndex: 1, yCm: 50 })];
  const lines = draw({ points, showRows: true }).filter(([name]) => name === 'lineTo');
  assert.deepEqual(lines, [
    ['lineTo', 40, 10],
    ['lineTo', 10, 50],
  ]);
});

// Leek and kale in two rows of one area and leek in another, drawn with their rows, the first plant of the first area chosen.
function drawTwoCrops() {
  const leek = { id: 'leek' },
    kale = { id: 'kale' };
  const points = [
    point('a', { areaId: 'area-a', crop: leek }),
    point('b', { areaId: 'area-a', crop: kale, xCm: 40, rowIndex: 1 }),
    point('a', { areaId: 'area-b', crop: leek, xCm: 70 }),
  ];
  return draw({
    points,
    cropColor: (crop) => (crop.id === 'leek' ? '#00aa00' : '#aa00aa'),
    showRows: true,
    picked: new Map([['area-a', new Set(['a'])]]),
  });
}

test('a plant and its row take the colour cropColor gives their crop', () => {
  const calls = drawTwoCrops();
  const colours = (name) =>
    calls.filter(([call, property]) => call === 'set' && property === name).map(([, , value]) => value);
  assert.deepEqual(colours('fillStyle').sort(), ['#00aa00', '#aa00aa']);
  assert.deepEqual(colours('strokeStyle').slice(0, 3), ['#00aa00', '#aa00aa', '#00aa00']);
});

test('a chosen plant is named by its area too', () => {
  assert.equal(arcs(drawTwoCrops(), 7 / pixelsPerCm).length, 1);
});
