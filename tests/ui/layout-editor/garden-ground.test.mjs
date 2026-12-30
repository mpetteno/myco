/*
 * The ground of the garden drawing: its colour is that of the season of today, and the grid over a
 * bed has none. See docs/appearance.md, "The ground of the garden".
 */

import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule, moduleDirectory } from '../../support/loader.mjs';
import { act, createElement, render, unmount } from '../../support/ui/dom.mjs';

const konva = join(moduleDirectory, 'konva-ground.mjs');

writeFileSync(konva, 'export const Shape = () => null;');

const { GardenGrid } = await loadModule('src/features/layout-editor/drawing/components/GardenGrid.tsx', 'garden-grid', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  plugins: [
    { name: 'konva-ground', enforce: 'pre', resolveId: (source) => (source === 'react-konva' ? konva : undefined) },
  ],
});

const { canvasPalette } = await loadModule('src/shared/theme/canvasPalette.ts', 'ground-palette');

const { getContext } = window.HTMLCanvasElement.prototype;

after(() => {
  window.HTMLCanvasElement.prototype.getContext = getContext;
  return cleanupModules();
});

afterEach(unmount);

const filled = [];

window.HTMLCanvasElement.prototype.getContext = () => ({
  fillRect() {
    filled.push(this.fillStyle);
  },
  strokeRect() {},
});

const draw = async (props) => {
  filled.length = 0;
  await render(createElement(GardenGrid, { widthCm: 500, lengthCm: 500, pixelsPerCm: 1, dark: false, ...props }));
  return [...filled];
};

test('the ground of the garden has the colour of the season of today, in either theme', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date('2027-03-20T12:00:00') });
  const { garden } = canvasPalette(false);
  assert.deepEqual(await draw(), [garden.winter]);
  await unmount();
  t.mock.timers.setTime(new Date('2027-07-15T12:00:00').getTime());
  assert.deepEqual(await draw({ dark: true }), [canvasPalette(true).garden.summer]);
});

test('the ground is drawn again, once, on the day the season changes', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date('2027-03-20T12:00:00') });
  const { garden } = canvasPalette(false);
  await draw();
  filled.length = 0;
  await act(async () => t.mock.timers.tick(24 * 60 * 60 * 1000));
  assert.deepEqual(filled, [garden.spring], 'drawn again once, when spring starts');
});

test('the grid over a bed has no ground', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date('2027-07-15T12:00:00') });
  assert.deepEqual(await draw({ surface: 'bed' }), [], 'over a bed there is only the grid');
});

// How light a colour written as #rrggbb is, from 0 (black) to 1 (white).
function light(color) {
  const channel = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return [0.2126, 0.7152, 0.0722].reduce(
    (sum, share, index) => sum + share * channel(Number.parseInt(color.slice(1 + index * 2, 3 + index * 2), 16) / 255),
    0,
  );
}

// How light the ground is in each season, from summer to winter.
const seasonsOf = ({ garden }) => [garden.summer, garden.spring, garden.autumn, garden.winter].map(light);

test('the ground gets darker from summer through spring and autumn to winter, in either theme', () => {
  for (const dark of [false, true]) {
    const seasons = seasonsOf(canvasPalette(dark));
    assert.deepEqual(
      seasons,
      [...seasons].sort((a, b) => b - a),
    );
  }
});

test('the ground is never the colour of a bed: lighter than the beds on the light theme, darker on the dark one', () => {
  for (const dark of [false, true]) {
    const palette = canvasPalette(dark);
    // On the light theme the dark guides need a ground lighter than the beds, and the other way round.
    assert.ok(seasonsOf(palette).every((ground) => (dark ? ground < light(palette.bed) : ground > light(palette.bed))));
  }
});
