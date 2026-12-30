/*
 * Loads the garden workspace for the UI tests with the repository stand-ins of
 * tests/support/stand-ins (they read `globalThis.__fixture`) and a stand-in for the canvas.
 * The real canvas is tested in tests/ui/layout-editor/focused-canvas.test.mjs.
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
// keeps the moves that reach it on its own element, for `cameraMoves`: a drawing drawn again
// starts with none, and a hidden one keeps its own.
const recorder = `const [moves] = useState(() => []);
    useEffect(() => props.camera?.handle?.attach((move) => moves.push(move)), [props.camera?.handle]);`;

writeFileSync(
  canvas,
  `import { createElement, useEffect, useState } from 'react';
  import { useScopedId } from ${JSON.stringify(resolve('src/shared/ui/FieldScope.tsx'))};
  export const BedPlantingMarks = () => null;
  export const AreaPlanCanvas = (props) => {
    globalThis.__areaCanvas = props;
    ${recorder}
    return createElement('div', {
      ref: (node) => { if (node) node.cameraMoves = moves; },
      'data-testid': 'bed-canvas',
      'data-editor-drawing': '',
      id: useScopedId('bed-area-canvas'),
      tabIndex: 0,
    });
  };`,
);

writeFileSync(
  gardenCanvas,
  `import { createElement, useEffect, useState } from 'react';
  import { useScopedId } from ${JSON.stringify(resolve('src/shared/ui/FieldScope.tsx'))};
  import { useGardenEditing } from ${JSON.stringify(resolve('src/features/layout-editor/garden/hooks/GardenEditingContext.ts'))};
  export const gardenCanvasId = 'garden-canvas';
  export const GardenCanvas = (props) => {
    const editing = useGardenEditing();
    const selection = { selectedId: props.selectedId, onSelect: props.onSelect };
    ${recorder}
    return createElement('button', {
      id: useScopedId(gardenCanvasId),
      ref: (node) => {
        if (!node) return;
        node.fixtureProps = { ...props, selection, handlers: editing, mode: editing };
        node.cameraMoves = moves;
      },
      'data-editor-drawing': '',
      disabled: !props.beds.length,
      onClick: () => props.onSelect(props.beds[0].id, { openDetails: true }),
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

export const editorFixturePlugin = () => {
  const repositories = standInPlugin();
  return {
    name: 'editor-fixtures',
    enforce: 'pre',
    resolveId(source) {
      if (source.endsWith('/BedPlantingMarks') || source.endsWith('/AreaPlanCanvas')) return canvas;
      if (source.endsWith('/GardenCanvas')) return gardenCanvas;
      if (source === 'react-konva') return konva;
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
 * The props the stand-in canvas last received: the bed's area drawing, grouped as the real canvas
 * takes them, or with 'garden' the garden drawing on screen (undefined when none is). The garden
 * drawing's are given with its `selection`, and with what the screen placed around it to say
 * what may be changed, as `handlers` and as `mode`.
 */
export function canvasProps(drawing = 'area') {
  if (drawing === 'area') return globalThis.__areaCanvas;
  const shown = [...document.querySelectorAll('button')].filter((item) => !item.closest('[hidden]'));
  return shown.find((item) => item.textContent === 'Select fixture bed')?.fixtureProps;
}

/**
 * The camera moves that reached the stand-in drawing on screen since it was drawn, oldest first:
 * the bed's area drawing's, or with 'garden' the garden drawing's. A move pressed with no
 * drawing attached, or one a hidden drawing took, is not among them.
 */
export function cameraMoves(drawing = 'area') {
  const shown =
    drawing === 'area'
      ? [...document.querySelectorAll('[data-testid="bed-canvas"]')]
      : [...document.querySelectorAll('button')].filter((item) => item.textContent === 'Select fixture bed');
  const drawn = shown.filter((item) => !item.closest('[hidden]'));
  assert.equal(drawn.length, 1, `one ${drawing} drawing on screen`);
  return drawn[0].cameraMoves;
}

/** A copy of the history records the editor stand-ins hold now, for `assertNoHistoryWrite`. */
export const historySnapshot = () => structuredClone(globalThis.__fixture.records ?? []);

/** Fails when the screen recorded, edited or deleted history, or wrote a draft, since `before` was taken. */
export function assertNoHistoryWrite(before) {
  const fixture = globalThis.__fixture;
  assert.deepEqual(fixture.records ?? [], before, 'no history record was written');
  assert.equal(fixture.recordEdits, undefined, 'no history record was edited');
  assert.equal(fixture.historyDeletes, undefined, 'no history record was deleted');
  assert.equal(fixture.draftWrites, undefined, 'no draft was written');
}
