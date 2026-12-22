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

function draw(props) {
  const { calls, context } = recorder();
  drawPlantingMarks(context, { dark: false, pixelsPerCm, ...props });
  return calls;
}

const point = (positionId, values = {}) => ({ xCm: 10, yCm: 10, areaIndex: 0, rowIndex: 0, positionId, ...values });
const arcs = (calls, radius) => calls.filter(([name, , , r]) => name === 'arc' && r === radius);

test('each plant is drawn as one circle', () => {
  const calls = draw({ points: [point('a'), point('b', { xCm: 40 }), point('c', { xCm: 70 })] });
  assert.equal(arcs(calls, 2.5 / pixelsPerCm).length, 3);
});

test('the plants of one crop are filled together, one fill per crop', () => {
  const points = [
    point('a', { colorKey: 'leek' }),
    point('b', { colorKey: 'leek' }),
    point('c', { colorKey: 'kale-3' }),
  ];
  const fills = draw({ points }).filter(([name]) => name === 'fill');
  assert.equal(fills.length, 2);
});

test('the chosen positions of the chosen area get a halo, and no other plant does', () => {
  const points = [point('a'), point('b'), point('a', { areaIndex: 1 })];
  const calls = draw({ points, selection: { areaIndex: 0, positions: new Set(['a']) } });
  assert.equal(arcs(calls, 7 / pixelsPerCm).length, 1);
});

test('with no chosen positions nothing is stroked', () => {
  const calls = draw({ points: [point('a')], selection: { areaIndex: 0, positions: new Set() } });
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

test(
  'a plant and its row take the colour cropColor gives their crop, and the chosen area is named by its id',
  { todo: 'red: one plan preview, and one crop colour (Stage 6)' },
  () => {
    const leek = { id: 'leek' },
      kale = { id: 'kale' };
    const cropColor = (crop) => (crop.id === 'leek' ? '#00aa00' : '#aa00aa');
    const points = [
      point('a', { areaId: 'area-a', crop: leek }),
      point('b', { areaId: 'area-a', crop: kale, xCm: 40, rowIndex: 1 }),
      point('a', { areaId: 'area-b', crop: leek, xCm: 70 }),
    ];
    const calls = draw({
      points,
      cropColor,
      showRows: true,
      selection: { areaId: 'area-a', positions: new Set(['a']) },
    });
    const colours = (name) =>
      calls.filter(([call, property]) => call === 'set' && property === name).map(([, , value]) => value);
    assert.deepEqual(colours('fillStyle').sort(), ['#00aa00', '#aa00aa']);
    assert.deepEqual(colours('strokeStyle').slice(0, 3), ['#00aa00', '#aa00aa', '#00aa00']);
    assert.equal(arcs(calls, 7 / pixelsPerCm).length, 1);
  },
);
