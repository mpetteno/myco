/*
 * Loads the garden workspace for the UI tests with the repository stand-ins of
 * tests/support/stand-ins (they read `globalThis.__fixture`) and, unless a test asks for the
 * real one, a stand-in for the canvas.
 */

import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

import { cleanupModules, loadModule, moduleDirectory as directory } from './loader.mjs';
import { standInPlugin } from './stand-ins/plugin.mjs';

const canvas = join(directory, 'canvas.mjs');
const gardenCanvas = join(directory, 'garden-canvas.mjs');
const konva = join(directory, 'konva.mjs');

// Each stand-in canvas attaches to the camera handle it is given, as the real canvas does, and
// writes down the moves that reach it, for `cameraMoves`.
const recorder = (drawing) => `useEffect(
    () => props.camera?.handle?.attach((move) => (globalThis.__cameraMoves ??= { area: [], garden: [] }).${drawing}.push(move)),
    [props.camera?.handle],
  );`;

writeFileSync(
  canvas,
  `import { createElement, useEffect } from 'react';
  import { useScopedId } from ${JSON.stringify(resolve('src/shared/ui/FieldScope.tsx'))};
  export const BedPlantingMarks = () => null;
  export const AreaPlanCanvas = (props) => {
    globalThis.__areaCanvas = props;
    ${recorder('area')}
    return createElement('div', {
      'data-testid': 'bed-canvas',
      'data-editor-drawing': '',
      id: useScopedId('bed-area-canvas'),
      tabIndex: 0,
    });
  };`,
);

writeFileSync(
  gardenCanvas,
  `import { createElement, useEffect } from 'react';
  import { useScopedId } from ${JSON.stringify(resolve('src/shared/ui/FieldScope.tsx'))};
  export const gardenCanvasId = 'garden-canvas';
  export const GardenCanvas = (props) => {
    ${recorder('garden')}
    return createElement('button', {
      id: useScopedId(gardenCanvasId),
      ref: (node) => { if (node) node.fixtureProps = props; },
      'data-editor-drawing': '',
      disabled: !props.beds.length,
      onClick: () => props.selection.onSelect(props.beds[0].id, { activate: true }),
    }, 'Select fixture bed');
  };`,
);

writeFileSync(
  konva,
  `import { createElement } from 'react';
  export const Group = (props) => { globalThis.__shapeGroup = props; return createElement('div', null, props.children); };
  export const Rect = () => null;
  export const Shape = (props) => { globalThis.__gridShape = props; return null; };
  export const Circle = (props) => { globalThis.__resizeHandles?.push(props); return null; };`,
);

export const editorFixturePlugin = (realCanvas = false) => {
  const repositories = standInPlugin();
  return {
    name: 'editor-fixtures',
    enforce: 'pre',
    resolveId(source) {
      if (!realCanvas && (source.endsWith('/BedPlantingMarks') || source.endsWith('/AreaPlanCanvas'))) return canvas;
      if (!realCanvas && source.endsWith('/GardenCanvas')) return gardenCanvas;
      if (!realCanvas && source === 'react-konva') return konva;
      return repositories.resolveId(source);
    },
  };
};

/** React stays out of the bundle so the components and the test's renderer share one copy. */
export const loadEditor = () =>
  loadModule('tests/support/editor-modules.ts', 'editor', {
    plugins: [editorFixturePlugin()],
    external: ['react', 'react-dom', 'react/jsx-runtime'],
  });

export const cleanupEditor = cleanupModules;

/**
 * The props the stand-in canvas last received, grouped as the real canvas takes them: the
 * bed's area drawing, or with 'garden' the garden drawing on screen (undefined when none is).
 */
export function canvasProps(drawing = 'area') {
  if (drawing === 'area') return globalThis.__areaCanvas;
  const shown = [...document.querySelectorAll('button')].filter((item) => !item.closest('[hidden]'));
  return shown.find((item) => item.textContent === 'Select fixture bed')?.fixtureProps;
}

/**
 * The camera moves that reached a stand-in canvas, oldest first: the bed's area drawing's, or
 * with 'garden' the garden drawing's. A move pressed with no canvas attached is not among them.
 */
export const cameraMoves = (drawing = 'area') => globalThis.__cameraMoves?.[drawing] ?? [];

/** A copy of the history records the editor stand-ins hold now, for `assertNoHistoryWrite`. */
export const historySnapshot = () => structuredClone(globalThis.__fixture.historyEvents ?? []);

/** Fails when the screen recorded, edited or deleted history, or wrote a draft, since `before` was taken. */
export function assertNoHistoryWrite(before) {
  const fixture = globalThis.__fixture;
  assert.deepEqual(fixture.historyEvents ?? [], before, 'no history record was written');
  assert.equal(fixture.historyEdits, undefined, 'no history record was edited');
  assert.equal(fixture.historyDeletes, undefined, 'no history record was deleted');
  assert.equal(fixture.draftWrites, undefined, 'no draft was written');
}
