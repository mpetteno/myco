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

writeFileSync(
  canvas,
  `import { createElement } from 'react';
  import { useScopedId } from ${JSON.stringify(resolve('src/shared/ui/FieldScope.tsx'))};
  export const BedPlantingMarks = () => null;
  export const AreaPlanCanvas = (grouped) => {
    const { selection, handlers, camera, mode, focus, ...rest } = grouped;
    const { keyboard, ...picked } = selection ?? {};
    const props = { ...rest, ...picked, keyboardSelection: keyboard, ...handlers, cameraCommand: camera?.command,
      panning: camera?.panning, ...mode, focus: focus?.area, focusZoom: focus?.zoom };
    const id = useScopedId('bed-area-canvas');
    const keyboardEnabled = !props.focus && (!props.readOnly || props.keyboardSelection);
    globalThis.__areaCanvas = props; globalThis.__editorCanvas = props;
    return createElement('div', { 'data-testid': 'bed-canvas', id: keyboardEnabled ? id : undefined,
      tabIndex: keyboardEnabled ? 0 : undefined });
  };`,
);

writeFileSync(
  gardenCanvas,
  `import { createElement } from 'react';
  export const gardenCanvasId = 'garden-canvas';
  export const GardenCanvas = (grouped) => {
    const { selection, camera, handlers, mode, ...rest } = grouped;
    const props = { ...rest, ...selection, cameraCommand: camera?.command, panning: camera?.panning, ...handlers, ...mode };
    globalThis.__gardenCanvas = props;
    return createElement('button', { ref: node => { if (node) node.fixtureProps = props; }, disabled: !props.beds.length, onClick: () => props.onSelect(props.beds[0].id, { activate: true }) }, 'Select fixture bed'); };`,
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
