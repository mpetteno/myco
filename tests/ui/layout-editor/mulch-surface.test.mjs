/*
 * The canvas mulch is painted on: made once for the areas, the plants and the scale it is drawn
 * at, and kept while the drawing around it changes. See docs/mulch.md.
 */

import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, afterEach, test } from 'node:test';

import { mulchArea } from '../../support/fixtures/mulch.mjs';
import { cleanupModules, loadModule, moduleDirectory } from '../../support/loader.mjs';
import { act, createElement, createRoot, setRoot, unmount } from '../../support/ui/dom.mjs';

const konva = join(moduleDirectory, 'konva-shape.mjs');

writeFileSync(konva, 'export const Shape = ({ sceneFunc }) => { sceneFunc(globalThis.__mulchScene); return null; };');

const { MulchMarks } = await loadModule('src/features/layout-editor/mulch/components/MulchMarks.tsx', 'mulch-marks', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  plugins: [
    { name: 'konva-shape', enforce: 'pre', resolveId: (source) => (source === 'react-konva' ? konva : undefined) },
  ],
});

window.HTMLCanvasElement.prototype.getContext = () => null;

after(cleanupModules);

afterEach(async () => {
  await unmount();
  delete globalThis.__mulchScene;
});

test('the mulch is painted again for other areas or another zoom, not while the drawing around it changes', async () => {
  const drawn = [];
  globalThis.__mulchScene = { drawImage: (surface) => drawn.push(surface) };
  const root = setRoot(createRoot(document.getElementById('root')));
  const same = { areas: [mulchArea()], points: [], bed: { widthCm: 120, lengthCm: 200 }, pixelsPerCm: 2 };
  const draw = (props) => act(async () => root.render(createElement(MulchMarks, { ...same, ...props })));
  await draw();
  // A bed moved in the garden is another object of the same size.
  await draw({ bed: { ...same.bed, xCm: 50 } });
  assert.equal(new Set(drawn).size, 1);
  await draw({ pixelsPerCm: 4 });
  assert.equal(new Set(drawn).size, 2);
  await draw({ pixelsPerCm: 4, areas: [mulchArea()] });
  assert.equal(new Set(drawn).size, 3);
  const before = drawn.length;
  await draw({ areas: [] });
  assert.equal(drawn.length, before, 'without mulch nothing is drawn');
});
