/*
 * What PlantingMarks draws: its Konva shape is replaced by a stub, and the
 * shape's draw function runs on a context that records every call.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

// The shape draws through its sceneFunc; the test calls the component as a function and reads that prop.
const konvaStub = {
  name: 'konva-stub',
  enforce: 'pre',
  resolveId: (source) => (source === 'react-konva' ? '\0konva-stub' : undefined),
  load: (id) => (id === '\0konva-stub' ? 'export const Shape = () => null;' : undefined),
};

const { PlantingMarks } = await loadModule(
  'src/features/layout-editor/planting/components/PlantingMarks.tsx',
  'planting-marks',
  { plugins: [konvaStub] },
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
  PlantingMarks({ dark: false, pixelsPerCm, ...props }).props.sceneFunc(context);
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
