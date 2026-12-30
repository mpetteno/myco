/*
 * The canvas mulch is painted on: made once for the areas, the plants, the scale it is drawn
 * at and the looks the catalogue gives the materials, and kept while the drawing around it
 * changes. See docs/mulch.md.
 */

import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, afterEach, test } from 'node:test';

import { chips, mulchArea, straw } from '../../support/fixtures/mulch.mjs';
import { cleanupModules, loadModule, moduleDirectory } from '../../support/loader.mjs';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement, createRoot, readAgain, setRoot, unmount } from '../../support/ui/dom.mjs';

const konva = join(moduleDirectory, 'konva-shape.mjs');

writeFileSync(konva, 'export const Shape = ({ sceneFunc }) => { sceneFunc(globalThis.__mulchScene); return null; };');

const entry = join(moduleDirectory, 'mulch-marks-entry.ts');

writeFileSync(
  entry,
  `export { MulchMarks } from ${JSON.stringify(resolve('src/features/layout-editor/mulch/components/MulchMarks.tsx'))};
  export { layeredMulchColor } from ${JSON.stringify(resolve('src/features/layout-editor/mulch/utils/mulchRendering.ts'))};`,
);

// The drawing reads the looks from the catalogue's mulch tables, here the fixture's `mulchCatalogue`.
const { MulchMarks, layeredMulchColor } = await loadModule(entry, 'mulch-marks', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  plugins: [
    { name: 'konva-shape', enforce: 'pre', resolveId: (source) => (source === 'react-konva' ? konva : undefined) },
    standInPlugin(['mulchCatalogueRepository', 'catalogueRemovalRepository']),
  ],
});

window.HTMLCanvasElement.prototype.getContext = () => null;

after(cleanupModules);

afterEach(async () => {
  await unmount();
  delete globalThis.__mulchScene;
  delete globalThis.__fixture;
  window.HTMLCanvasElement.prototype.getContext = () => null;
});

// The catalogue's saved materials, each with the look it has there.
const catalogueWith = (...types) => ({ mulchCatalogue: { types, categories: [] } });

// Records the colour each area is filled with on every canvas painted from here on.
function fills() {
  const colors = [];
  window.HTMLCanvasElement.prototype.getContext = () => ({
    fillStyle: '',
    scale() {},
    fillRect() {
      colors.push(this.fillStyle);
    },
    beginPath() {},
    moveTo() {},
    arc() {},
    fill() {},
  });
  return colors;
}

test('the mulch is painted again for other areas or another zoom, not while the drawing around it changes', async () => {
  globalThis.__fixture = catalogueWith();
  const drawn = [];
  globalThis.__mulchScene = { drawImage: (surface) => drawn.push(surface) };
  const root = setRoot(createRoot(document.getElementById('root')));
  const same = { areas: [mulchArea()], points: [], bed: { widthCm: 120, lengthCm: 200 }, pixelsPerCm: 2 };
  const draw = (props) => act(async () => root.render(createElement(MulchMarks, { ...same, ...props })));
  await draw();
  // Painted when it is first drawn, and once more when the catalogue has answered with its looks.
  const first = new Set(drawn).size;
  // A bed moved in the garden is another object of the same size.
  await draw({ bed: { ...same.bed, xCm: 50 } });
  assert.equal(new Set(drawn).size, first);
  await draw({ pixelsPerCm: 4 });
  assert.equal(new Set(drawn).size, first + 1);
  await draw({ pixelsPerCm: 4, areas: [mulchArea()] });
  assert.equal(new Set(drawn).size, first + 2);
  const before = drawn.length;
  await draw({ areas: [] });
  assert.equal(drawn.length, before, 'without mulch nothing is drawn');
});

test('an area is painted in the colour of the look its materials have in the catalogue, not of their names', async () => {
  // The layers' own copies carry no look, and their names say nothing: Straw is drawn as bark.
  globalThis.__fixture = catalogueWith({ ...straw, look: 'bark' }, { ...chips, look: 'hay' });
  globalThis.__mulchScene = { drawImage() {} };
  const colors = fills();
  const [area] = [mulchArea()];
  const root = setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(
      createElement(MulchMarks, { areas: [area], points: [], bed: { widthCm: 120, lengthCm: 200 }, pixelsPerCm: 2 }),
    ),
  );
  const looks = new Map([
    [straw.id, 'bark'],
    [chips.id, 'hay'],
  ]);
  assert.equal(colors.at(-1), layeredMulchColor(area.mulch, looks));
  assert.notEqual(colors.at(-1), layeredMulchColor(area.mulch, new Map()));
  assert.deepEqual(globalThis.__fixture.reads, ['mulch'], 'the catalogue is asked once');
});

// A drawing of mulch over a catalogue where Straw looks like straw and Wood chips like nothing
// known. `draw` draws the areas given; `drawn` holds every surface put on the scene, and `colors`
// the colour each area was filled with.
function mulchDrawing() {
  globalThis.__fixture = catalogueWith({ ...straw, look: 'straw' }, { ...chips, look: 'other' });
  const drawn = [];
  globalThis.__mulchScene = { drawImage: (surface) => drawn.push(surface) };
  const colors = fills();
  const same = { points: [], bed: { widthCm: 120, lengthCm: 200 }, pixelsPerCm: 2 };
  const root = setRoot(createRoot(document.getElementById('root')));
  const draw = (areas) => act(async () => root.render(createElement(MulchMarks, { ...same, areas })));
  return { draw, drawn, colors };
}

test('a garden without mulch reads no catalogue', async () => {
  const { draw } = mulchDrawing();
  const none = [];
  await draw(none);
  assert.equal(globalThis.__fixture.reads, undefined, 'nothing is read for a bed without mulch');
});

test('a look changed in the catalogue paints the mulch again in its colour, and the same looks read again paint nothing', async () => {
  const { draw, drawn, colors } = mulchDrawing();
  const [area] = [mulchArea()];
  const areas = [area];
  await draw(areas);
  const before = colors.at(-1);
  await draw(areas);
  const surfaces = new Set(drawn).size;
  await readAgain();
  assert.equal(new Set(drawn).size, surfaces, 'the same looks read again paint nothing');
  globalThis.__fixture.mulchCatalogue.types[1].look = 'leaves';
  await readAgain();
  assert.equal(new Set(drawn).size, surfaces + 1);
  assert.notEqual(colors.at(-1), before);
  assert.equal(
    colors.at(-1),
    layeredMulchColor(
      area.mulch,
      new Map([
        [straw.id, 'straw'],
        [chips.id, 'leaves'],
      ]),
    ),
  );
});
