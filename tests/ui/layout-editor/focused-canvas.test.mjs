import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, afterEach, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule, moduleDirectory as directory } from '../../support/loader.mjs';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import {
  act,
  createElement,
  createRoot as createReactRoot,
  emulatePhone,
  setRoot,
  unmount,
} from '../../support/ui/dom.mjs';

window.HTMLCanvasElement.prototype.getContext = () => ({ measureText: (text) => ({ width: text.length * 7 }) });

// A root the page unmounts after each test, even one that fails.
const createRoot = (container) => setRoot(createReactRoot(container));
const stub = join(directory, 'surfaces.mjs');

writeFileSync(
  stub,
  `import {createElement,forwardRef,useImperativeHandle,useRef} from 'react';
  export const Stage=forwardRef(({children,onTap},ref)=>{globalThis.__stageTap=onTap;useImperativeHandle(ref,()=>({find:()=>globalThis.__cameraDragNodes??[]}));return createElement('div',null,children)});
  export const Layer=(props)=>{globalThis.__focusLayer=props;globalThis.__cameraAreas=[];return createElement('div',null,props.children)};
  export const Group=props=>{
    if(props.onTap)globalThis.__composterGroup=props;
    if(props.onTap)(globalThis.__tapGroups??=[]).push(props);
    if(props.children?.props?.text)(globalThis.__nameLabels??={})[props.children.props.text]=props;
    return createElement('div',null,props.children);
  };
  export const Text=({text,fill})=>createElement('span',{'data-fill':fill},text);
  export const Line=()=>null;
  export const Rect=props=>{if(props.fill)globalThis.__focusRect=props;else globalThis.__outlines?.push(props);return null};export const Shape=()=>null;
  export const Circle=(props)=>{globalThis.__focusHandles.push(props);return null};
  export const BedShape=(grouped)=>{const props={bed:grouped.bed,...grouped.room,...grouped.look,...grouped.access,...grouped.handlers};const {bed,onOpen}=props;globalThis.__cameraShape=props;globalThis.__focusOpen=onOpen;globalThis.__focusShown=bed;(globalThis.__focusShapes??={})[bed.id]=bed;(globalThis.__focusShapeProps??={})[bed.id]=props;globalThis.__cameraAreas.push(bed.id);globalThis.__focusHandles=[];return null};
  export const useElementSize=()=>({ref:useRef(null),sizePx:globalThis.__focusSize});
  export const useDarkMode=()=>globalThis.__focusDark??false;
  export const GardenGrid=()=>null;export const MulchMarks=()=>null;
  export const PlantingMarks=()=>null;export const AreaMeasurementGuides=()=>createElement('i',{'data-guides':''});
  export const BedAlignmentGuides=()=>null;export const Label=Group;export const Tag=()=>null;
`,
);

const entry = join(directory, 'entry.ts');

writeFileSync(
  entry,
  `export * from ${JSON.stringify(resolve('src/features/canvas/utils/canvasCamera.ts'))}; export { GardenCanvas } from ${JSON.stringify(resolve('src/features/layout-editor/garden/components/GardenCanvas.tsx'))}; export { GardenEditingContext } from ${JSON.stringify(resolve('src/features/layout-editor/garden/hooks/GardenEditingContext.ts'))}; export { AreaPlanCanvas } from ${JSON.stringify(resolve('src/features/layout-editor/area/components/AreaPlanCanvas.tsx'))}; export { previewPlan } from ${JSON.stringify(resolve('src/domain/layout/planPreview.ts'))}; export { BedPlantingMarks } from ${JSON.stringify(resolve('src/features/layout-editor/planting/components/BedPlantingMarks.tsx'))};`,
);

const {
  GardenCanvas,
  GardenEditingContext,
  AreaPlanCanvas,
  BedPlantingMarks,
  previewPlan,
  zoomCamera,
  fitBoundsCamera,
} = await loadModule(entry, 'canvas', {
  plugins: [
    {
      name: 'focus-surfaces',
      enforce: 'pre',
      resolveId(source) {
        if (
          source === 'react-konva' ||
          [
            '/BedShape',
            '/useElementSize',
            '/useTheme',
            '/GardenGrid',
            '/MulchMarks',
            '/PlantingMarks',
            '/AreaMeasurementGuides',
            '/BedAlignmentGuides',
          ].some((suffix) => source.endsWith(suffix))
        )
          return stub;
      },
    },
    // The canvas shows catalogue names in the person's language: that read is answered "no translations".
    standInPlugin(['translationRepository', 'catalogueRepository']),
  ],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

const { cameraHandle } = await loadModule('src/features/canvas/utils/cameraHandle.ts', 'camera-handle-ui');

// The garden drawing as a screen that edits it places it: with what may be changed around it.
const EditedGarden = ({ selection, handlers, mode, ...props }) =>
  createElement(
    GardenEditingContext,
    { value: { ...mode, ...handlers } },
    createElement(GardenCanvas, { ...props, ...selection }),
  );

// What the stand-in canvas parts left on globalThis, put back so no test reads another's.
afterEach(() => {
  for (const name of [
    '__cameraAreas',
    '__cameraShape',
    '__composterGroup',
    '__focusLayer',
    '__focusOpen',
    '__focusRect',
    '__focusShapeProps',
    '__nameLabels',
    '__focusShown',
    '__focusSize',
    '__stageTap',
    '__tapGroups',
  ])
    delete globalThis[name];
  globalThis.__cameraDragNodes = [];
  globalThis.__focusHandles = [];
  globalThis.__focusDark = false;
});

after(cleanupModules);

test('current area canvas shows resize handles only in explicit Resize mode', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  globalThis.__focusHandles = [];
  const root = createRoot(document.getElementById('root'));
  const props = {
    bed,
    plan: areaPlan(rows({ id: 'selected-area' })),
    selection: { selectedId: 'selected-area', onSelect() {} },
    handlers: { onBounds() {} },
  };
  await act(async () => root.render(createElement(AreaPlanCanvas, props)));
  assert.equal(globalThis.__focusHandles.length, 0);
  await act(async () => root.render(createElement(AreaPlanCanvas, { ...props, mode: { resizing: true } })));
  assert.equal(globalThis.__focusHandles.length, 8);
  await act(async () =>
    root.render(createElement(AreaPlanCanvas, { ...props, mode: { resizing: true, readOnly: true } })),
  );
  assert.equal(globalThis.__focusHandles.length, 0);
});

const cameraSnapshot = () => ({
  x: globalThis.__focusLayer.x,
  y: globalThis.__focusLayer.y,
  scale: globalThis.__focusLayer.scaleX,
  rotation: globalThis.__focusLayer.rotation,
});

const surface = () => document.getElementById('bed-area-canvas');

test('area canvas distinguishes clicks from drags and supports selecting and opening areas by keyboard', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root')),
    selections = [];
  const first = rows({ id: 'first', widthCm: 50 }),
    second = rows({ id: 'second', xCm: 50, widthCm: 50 });
  const props = { bed, plan: areaPlan(first, second), handlers: { onBounds() {} } };
  const onSelect = (...selection) => selections.push(selection);
  const render = (selectedId) =>
    act(async () => root.render(createElement(AreaPlanCanvas, { ...props, selection: { selectedId, onSelect } })));
  const key = (value) =>
    act(async () =>
      surface().dispatchEvent(new window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true })),
    );
  await render(first.id);
  assert.equal(surface().tabIndex, 0);
  await act(async () => globalThis.__cameraShape.onSelect(false));
  await act(async () => globalThis.__cameraShape.onSelect(true));
  await key('ArrowRight');
  await render(second.id);
  await key('Enter');
  await key('Escape');
  assert.deepEqual(selections, [
    [second.id, { openDetails: false }],
    [second.id, { openDetails: true }],
    [second.id, { openDetails: false }],
    [second.id, { openDetails: true }],
    [null],
  ]);
});

test('the read-only bed canvas supports keyboard selection in the workspace without enabling edits', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root'));
  const unified = rows({ id: 'recorded-area' }),
    selections = [];
  const props = {
    plan: areaPlan(unified),
    bed,
    handlers: { onBounds: () => assert.fail('Read-only canvas wrote bounds') },
    mode: { readOnly: true, resizing: true },
  };
  const onSelect = (...args) => selections.push(args);
  const render = (id, keyboard = true) =>
    act(async () =>
      root.render(createElement(AreaPlanCanvas, { ...props, selection: { selectedId: id, onSelect, keyboard } })),
    );
  const key = (value) =>
    act(async () =>
      surface().dispatchEvent(
        new window.KeyboardEvent('keydown', {
          key: value,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
  await render(null);
  assert.equal(surface().tabIndex, 0);
  await key('ArrowRight');
  await render(unified.id);
  await key('Enter');
  await key('Escape');
  assert.deepEqual(selections, [[unified.id, { openDetails: false }], [unified.id, { openDetails: true }], [null]]);
  assert.equal(globalThis.__focusHandles.length, 0);
  await render(null, false);
  assert.equal(surface(), null);
});

function touch(type, points) {
  const event = new window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: points.map(([clientX, clientY]) => ({ clientX, clientY })) });
  surface().dispatchEvent(event);
}

test('a tap right after a pinch selects nothing, and one after the click window selects', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root')),
    selections = [];
  const props = { bed, plan: areaPlan(rows()), handlers: { onBounds() {} } };
  const selection = { selectedId: null, onSelect: (id) => selections.push(id) };
  await act(async () => root.render(createElement(AreaPlanCanvas, { ...props, selection })));
  await act(async () =>
    touch('touchstart', [
      [200, 200],
      [300, 200],
    ]),
  );
  await act(async () =>
    touch('touchmove', [
      [180, 200],
      [320, 200],
    ]),
  );
  await act(async () => touch('touchend', []));
  await act(async () => globalThis.__cameraShape.onSelect(true));
  t.mock.timers.tick(300);
  await act(async () => globalThis.__cameraShape.onSelect(true));
  assert.deepEqual(selections, [], 'a tap within the click window after a gesture is part of it');
  t.mock.timers.tick(100);
  await act(async () => globalThis.__cameraShape.onSelect(true));
  assert.deepEqual(selections, ['area-a']);
});

test('anchored zoom keeps the same point under the cursor at either bed rotation and clamps extreme wheel input', () => {
  for (const rotationDeg of [0, 90]) {
    const view = { xPx: 230, yPx: 80, pixelsPerCm: 2, rotationDeg },
      anchor = { xPx: 300, yPx: 200 };
    const zoomed = zoomCamera(view, anchor, 1.75, 2);
    assert.equal((anchor.xPx - zoomed.xPx) / zoomed.pixelsPerCm, (anchor.xPx - view.xPx) / view.pixelsPerCm);
    assert.equal((anchor.yPx - zoomed.yPx) / zoomed.pixelsPerCm, (anchor.yPx - view.yPx) / view.pixelsPerCm);
    assert.equal(zoomCamera(view, anchor, 1e9, 2).pixelsPerCm, 64);
    assert.equal(zoomCamera(view, anchor, 1e-9, 2).pixelsPerCm, 1);
    const area = { xCm: 70, yCm: 40, widthCm: 20, lengthCm: 60 };
    const focused = fitBoundsCamera(area, { widthPx: 600, heightPx: 400 }, view);
    const center = rotationDeg ? { x: -70, y: 80 } : { x: 80, y: 70 };
    assert.equal(focused.xPx + center.x * focused.pixelsPerCm, 300);
    assert.equal(focused.yPx + center.y * focused.pixelsPerCm, 200);
    assert.equal(focused.rotationDeg, rotationDeg);
  }
});

test('inline focus keeps neighbours and selection, edits, resize previews and status headers never refit the camera', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root'));
  const first = rows({ id: 'first', widthCm: 50, lengthCm: 80 }),
    second = rows({ id: 'second', xCm: 50, widthCm: 50, lengthCm: 80 });
  const selection = { selectedId: first.id, onSelect() {} };
  const props = { bed, plan: areaPlan(first, second), selection, handlers: { onBounds() {} } };
  const camera = cameraHandle();
  await act(async () => root.render(createElement(AreaPlanCanvas, { ...props, camera: { handle: camera } })));
  await act(async () => camera.focus(first.id));
  const focused = cameraSnapshot();
  assert.deepEqual(globalThis.__cameraAreas, ['first', 'second']);
  await act(async () =>
    root.render(
      createElement(AreaPlanCanvas, {
        ...props,
        selection: { ...selection, selectedId: null },
        camera: { handle: camera },
      }),
    ),
  );
  assert.deepEqual(cameraSnapshot(), focused);
  await act(async () =>
    root.render(
      createElement(AreaPlanCanvas, {
        ...props,
        plan: areaPlan({ ...first, widthCm: 40 }, second),
        camera: { handle: camera },
        mode: { resizing: true },
      }),
    ),
  );
  assert.deepEqual(cameraSnapshot(), focused, 'geometry changes do not recenter a focused area');
  const handle = globalThis.__focusHandles[0];
  await act(async () => handle.onDragStart());
  assert.deepEqual(cameraSnapshot(), focused, 'preview does not refit');
  await act(async () => camera.fit());
  assert.ok(cameraSnapshot().scale < focused.scale);
});

test('an area in focus stays whole when the drawing gets smaller, and moves only when it would be cut', async () => {
  globalThis.__focusSize = { widthPx: 337, heightPx: 630 };
  const root = createRoot(document.getElementById('root'));
  const area = rows({ id: 'long', widthCm: 100, lengthCm: 200 });
  const camera = cameraHandle();
  const draw = (sizePx) => {
    globalThis.__focusSize = sizePx;
    return act(async () =>
      root.render(
        createElement(AreaPlanCanvas, {
          bed,
          plan: areaPlan(area),
          selection: { selectedId: area.id, onSelect() {} },
          handlers: {},
          camera: { handle: camera },
        }),
      ),
    );
  };
  // How far the area's top and bottom stand from the edges of the drawing.
  const room = ({ heightPx }) => {
    const { y, scale } = cameraSnapshot();
    const top = y + area.yCm * scale;
    return [top, heightPx - top - area.lengthCm * scale].map(Math.round);
  };
  const tall = { widthPx: 337, heightPx: 630 };
  const less = { widthPx: 337, heightPx: 600 };
  const short = { widthPx: 337, heightPx: 400 };
  await draw(tall);
  await act(async () => camera.focus(area.id));
  const focused = cameraSnapshot().scale;
  await draw(less);
  assert.equal(cameraSnapshot().scale, focused, 'an area still whole keeps its size');
  await draw(short);
  assert.deepEqual(room(short), [32, 32]);
  await draw(tall);
  assert.equal(cameraSnapshot().scale, focused, 'the room given back gives the size back');
  await act(async () => camera.zoomIn());
  const zoomed = cameraSnapshot().scale;
  await draw(short);
  assert.equal(cameraSnapshot().scale, zoomed, 'a zoom chosen by the person stays');
});

test('wheel and touch zoom and mouse pan change only the camera, including cancelling an area drag before a pinch', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root')),
    commits = [],
    selections = [];
  const props = {
    bed,
    plan: areaPlan(rows()),
    selection: { selectedId: 'area-a', onSelect: (id) => selections.push(id) },
    handlers: { onBounds: (...args) => commits.push(args) },
    mode: { resizing: true },
  };
  await act(async () => root.render(createElement(AreaPlanCanvas, props)));
  const initial = cameraSnapshot();
  await act(async () =>
    surface().dispatchEvent(
      new window.WheelEvent('wheel', {
        clientX: 250,
        clientY: 200,
        deltaY: -100,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  const wheel = cameraSnapshot();
  assert.ok(wheel.scale > initial.scale);
  assert.ok(Math.abs((250 - wheel.x) / wheel.scale - (250 - initial.x) / initial.scale) < 1e-10);
  const handle = globalThis.__focusHandles.find((item) => item.x === 100 && item.y === 200);
  await act(async () => handle.onDragStart());
  const node = { x: () => 100, y: () => 200, position() {} };
  globalThis.__cameraDragNodes = [{ stopDrag: () => handle.onDragEnd({ target: node }) }];
  await act(async () =>
    touch('touchstart', [
      [200, 200],
      [300, 200],
    ]),
  );
  globalThis.__cameraDragNodes = [];
  await act(async () =>
    touch('touchmove', [
      [160, 220],
      [360, 220],
    ]),
  );
  const pinch = cameraSnapshot();
  assert.ok(Math.abs(pinch.scale - wheel.scale * 2) < 1e-10);
  assert.ok(Math.abs((260 - pinch.x) / pinch.scale - (250 - wheel.x) / wheel.scale) < 1e-10);
  await act(async () => touch('touchend', [[160, 220]]));
  await act(async () => touch('touchmove', [[180, 240]]));
  await act(async () => touch('touchend', []));
  assert.deepEqual(commits, [], 'stopping an area or handle drag must not commit it');
  assert.deepEqual(selections, []);
  await act(async () => root.render(createElement(AreaPlanCanvas, { ...props, camera: { panning: true } })));
  const beforePan = cameraSnapshot();
  await act(async () =>
    surface().dispatchEvent(
      new window.MouseEvent('mousedown', { button: 0, clientX: 100, clientY: 100, bubbles: true }),
    ),
  );
  await act(async () => window.dispatchEvent(new window.MouseEvent('mousemove', { clientX: 160, clientY: 130 })));
  await act(async () => window.dispatchEvent(new window.MouseEvent('mouseup')));
  assert.equal(cameraSnapshot().x, beforePan.x + 60);
  assert.equal(cameraSnapshot().y, beforePan.y + 30);
  assert.deepEqual(commits, []);
  assert.deepEqual(selections, []);
});

test('garden handles keep their preview across a drag and resize their areas and stop below minimum planting space', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root')),
    commits = [],
    blocked = [];
  const planted = { ...bed, areaPlan: areaPlan(rows()) };
  await act(async () =>
    root.render(
      createElement(EditedGarden, {
        dimensions: { widthCm: 500, lengthCm: 500 },
        beds: [planted],
        selection: { selectedId: bed.id, onSelect() {} },
        handlers: {
          onMoveBed() {},
          onResizeBed: (id, bounds) => commits.push(bounds),
          onResizeBlocked: (error) => blocked.push(error),
          onEditBed() {},
        },
        mode: { resizing: true },
      }),
    ),
  );
  assert.equal(globalThis.__focusHandles.length, 8);
  const handle = globalThis.__focusHandles.find((item) => item.x === 100 && item.y === 200);
  const camera = cameraSnapshot(),
    node = {
      value: { x: 30, y: 200 },
      x() {
        return this.value.x;
      },
      y() {
        return this.value.y;
      },
      position(value) {
        this.value = value;
      },
    };
  await act(async () => {
    handle.onDragStart();
    handle.onDragMove({ target: node });
  });
  assert.equal(blocked.at(-1).key, 'planting.validation.resizeFit');
  assert.equal(globalThis.__focusShown.widthCm, 100);
  assert.equal(node.x(), 100);
  await act(async () => handle.onDragEnd({ target: node }));
  assert.equal(
    blocked.at(-1).key,
    'planting.validation.resizeFit',
    'restoring the handle on drop retains the explanation',
  );
  await act(async () => handle.onDragStart());
  node.position({ x: 120, y: 200 });
  await act(async () => handle.onDragMove({ target: node }));
  assert.equal(blocked.at(-1), null);
  assert.equal(globalThis.__focusShown.widthCm, 120);
  node.position({ x: 130, y: 200 });
  await act(async () => handle.onDragMove({ target: node }));
  assert.equal(globalThis.__focusShown.widthCm, 130);
  assert.deepEqual(cameraSnapshot(), camera);
  await act(async () => handle.onDragEnd({ target: node }));
  assert.equal(commits.at(-1).widthCm, 130);
  assert.equal(commits.at(-1).areaPlan.areas[0].widthCm, 130);
});

// The text of a distance guide, not of a bed's size.
const distance = /^\d+ cm$/;

test('garden canvas shows dimensions only for the selected bed in both editing and read-only views', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const container = document.getElementById('root');
  const root = createRoot(container);
  const other = { ...bed, id: 'other', name: 'South bed', xCm: 150, widthCm: 80 };
  const props = {
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [bed, other],
    handlers: { onMoveBed() {}, onResizeBed() {}, onEditBed() {} },
  };
  const render = (selectedId, readOnly) =>
    act(async () =>
      root.render(
        createElement(EditedGarden, { ...props, selection: { selectedId, onSelect() {} }, mode: { readOnly } }),
      ),
    );
  const labels = () =>
    [...container.querySelectorAll('span')].map((span) => span.textContent).filter((text) => !distance.test(text));

  for (const readOnly of [false, true]) {
    await render(null, readOnly);
    assert.deepEqual(labels(), [bed.name, other.name]);
    await render(bed.id, readOnly);
    assert.deepEqual(labels(), [bed.name, '100 × 200 cm', other.name]);
    await render(other.id, readOnly);
    assert.deepEqual(labels(), [bed.name, other.name, '80 × 200 cm']);
    await render(null, readOnly);
    assert.deepEqual(labels(), [bed.name, other.name]);
  }
});

test('garden canvas selects and moves composter footprints without bed handles in either theme', async () => {
  const root = createRoot(document.getElementById('root')),
    selections = [],
    commits = [],
    opened = [];
  globalThis.__focusSize = { widthPx: 360, heightPx: 640 };
  const composter = {
    id: 'composter',
    name: 'Composter',
    shape: 'cylinder',
    radiusCm: 25,
    heightCm: 70,
    xCm: 150,
    yCm: 0,
  };
  const props = {
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [bed],
    handlers: {
      onMoveComposter: (...args) => commits.push(args),
      onMoveBed() {},
      onResizeBed() {},
      onEditBed: (id) => opened.push(id),
    },
  };
  const onSelect = (...selection) => selections.push(selection);
  const render = ({ selectedId = composter.id, readOnly, composters = [composter] }) =>
    act(async () =>
      root.render(
        createElement(EditedGarden, {
          ...props,
          composters,
          selection: { selectedId, onSelect },
          mode: { resizing: true, readOnly },
        }),
      ),
    );
  const key = (value) =>
    act(async () =>
      document
        .getElementById('garden-canvas')
        .dispatchEvent(new window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true })),
    );
  await render({ selectedId: bed.id });
  await key('ArrowRight');
  assert.deepEqual(selections.at(-1), [composter.id, { openDetails: true }]);
  await render({});
  await key('Enter');
  assert.deepEqual(selections.at(-1), [composter.id, { openDetails: true }]);
  assert.deepEqual(opened, []);
  await act(async () => globalThis.__composterGroup.onTap());
  assert.deepEqual(selections.at(-1), [composter.id, { openDetails: true }]);
  assert.equal(
    globalThis.__focusHandles.some((shape) => shape.draggable),
    false,
  );
  assert.equal(globalThis.__focusHandles[0].radius, 25);
  assert.equal(globalThis.__focusHandles[0].fill, '#486a87');

  const node = {
    value: { x: 34, y: 0 },
    x() {
      return this.value.x;
    },
    y() {
      return this.value.y;
    },
    position(value) {
      this.value = value;
    },
  };
  await act(async () => {
    const shape = globalThis.__composterGroup;
    shape.onDragStart();
    shape.onDragMove({ target: node });
    assert.equal(node.x(), composter.xCm, 'the bed blocks the cylinder footprint');
    node.position({ x: -62, y: -23 });
    shape.onDragMove({ target: node });
    shape.onDragEnd({ target: node });
  });
  assert.deepEqual(commits, [[composter.id, { xCm: -60, yCm: -25 }]]);

  globalThis.__focusDark = true;
  const outside = { id: composter.id, name: composter.name, shape: 'cube', sideCm: 50, xCm: -150, yCm: 550 };
  await render({ readOnly: true, composters: [outside] });
  assert.equal(globalThis.__composterGroup.draggable, false);
  assert.equal(globalThis.__focusRect.fill, '#476984');
  assert.equal(globalThis.__focusRect.width, globalThis.__focusRect.height);
  assert.equal(cameraSnapshot().rotation, 90);
  const label = globalThis.__nameLabels[outside.name];
  assert.equal(label.rotation, -90);
  assert.ok(label.x > outside.sideCm, 'the label sits outside the rotated footprint');
  for (const screen of [
    { widthPx: 360, heightPx: 640 },
    { widthPx: 1000, heightPx: 600 },
  ]) {
    globalThis.__focusSize = screen;
    await render({ readOnly: true, composters: [outside] });
    const camera = cameraSnapshot();
    const turn = camera.rotation === 90;
    const project = (x, y) => [camera.x + (turn ? -y : x) * camera.scale, camera.y + (turn ? x : y) * camera.scale];
    for (const [x, y] of [project(outside.xCm, outside.yCm), project(outside.xCm + 50, outside.yCm + 50)]) {
      assert.ok(x > 0 && x < screen.widthPx && y > 0 && y < screen.heightPx, 'the exterior footprint stays in frame');
    }
    if (!turn) {
      const below = globalThis.__nameLabels[outside.name];
      assert.ok(below.y > outside.sideCm, 'the label sits below an unrotated footprint');
    }
  }
});

test('a selected bed shows its distance to a composter nearer than the border', async () => {
  const root = createRoot(document.getElementById('root'));
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const placed = { ...bed, xCm: 100, yCm: 100, widthCm: 100, lengthCm: 100 };
  const composter = { id: 'composter', name: 'Bin', shape: 'cube', sideCm: 50, xCm: 235, yCm: 120 };
  const shownWith = async (composters) => {
    const props = {
      dimensions: { widthCm: 500, lengthCm: 500 },
      beds: [placed],
      composters,
      selection: { selectedId: placed.id, onSelect() {} },
      handlers: { onMoveBed() {}, onResizeBed() {}, onEditBed() {} },
    };
    await act(async () => root.render(createElement(EditedGarden, props)));
    return [...document.querySelectorAll('#root span')]
      .map((item) => item.textContent)
      .filter((text) => distance.test(text));
  };
  assert.deepEqual(await shownWith([]), ['100 cm', '300 cm', '100 cm', '300 cm']);
  assert.deepEqual(await shownWith([composter]), ['100 cm', '35 cm', '100 cm', '300 cm']);
  assert.deepEqual(
    await shownWith([{ ...composter, xCm: 550 }]),
    ['100 cm', '300 cm', '100 cm', '300 cm'],
    'one past the border',
  );
});

// A garden with composters as a screen that edits it draws it, nothing selected.
const withComposters = (composters, beds = [bed]) => ({
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds,
  composters,
  selection: { selectedId: null, onSelect() {} },
  handlers: { onMoveBed() {}, onResizeBed() {}, onEditBed() {} },
});

test('opening a composter sidebar shortens a long label without shifting the label center', async () => {
  const root = createRoot(document.getElementById('root'));
  const name = 'Composter of the kitchen garden';
  const composter = { id: 'composter', name, shape: 'cube', sideCm: 50, xCm: 600, yCm: -50 };
  const props = { ...withComposters([composter]), selection: { selectedId: composter.id, onSelect() {} } };
  for (const { closedWidth, openWidth, height, rotation } of [
    { closedWidth: 1000, openWidth: 610, height: 600, rotation: 0 },
    { closedWidth: 500, openWidth: 360, height: 640, rotation: 90 },
  ]) {
    const widths = [];
    for (const width of [closedWidth, openWidth, closedWidth]) {
      globalThis.__focusSize = { widthPx: width, heightPx: height };
      await act(async () => root.render(createElement(EditedGarden, props)));
      const camera = cameraSnapshot();
      const label = globalThis.__nameLabels[name];
      const text = label.children.props;
      assert.equal(camera.rotation, rotation);
      assert.equal(label.rotation, -rotation, 'level with the screen');
      assert.equal(text.align, 'center');
      // The label is drawn in pixels, from its left end, inside the group of its composter.
      assert.equal(label.scaleX * camera.scale, 1);
      const leftPx = camera.x + (rotation ? -composter.yCm - label.y : composter.xCm + label.x) * camera.scale;
      const middlePx = camera.x + (rotation ? -composter.yCm - 25 : composter.xCm + 25) * camera.scale;
      assert.ok(Math.abs(leftPx + text.width / 2 - middlePx) < 1e-6, 'in the middle of its composter');
      assert.ok(leftPx >= 7.99);
      assert.ok(leftPx + text.width <= width - 7.99);
      widths.push(text.width);
    }
    assert.ok(widths[1] < widths[0]);
    assert.equal(widths[2], widths[0]);
  }
});

// Two composters side by side, and the labels that say their names.
async function twoBinsSideBySide() {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root'));
  const bin = (id, name, xCm) => ({ id, name, shape: 'cube', sideCm: 50, xCm, yCm: 300 });
  await act(async () =>
    root.render(
      createElement(EditedGarden, withComposters([bin('a', 'Compost one', 300), bin('b', 'Compost two', 350)])),
    ),
  );
  return ['Compost one', 'Compost two'].map((name) => globalThis.__nameLabels[name]);
}

test('a composter’s label is as wide as its name', async () => {
  const [one, two] = await twoBinsSideBySide();
  // The stand-in measures 7 px a letter; the outline adds 2 px at each end.
  assert.deepEqual([one.children.props.width, two.children.props.width], [81, 81]);
});

test('of two composters side by side, the first has its name under it and the second above, each in its middle', async () => {
  const [one, two] = await twoBinsSideBySide();
  const { scale } = cameraSnapshot();
  assert.ok(Math.abs(one.y * scale - (50 * scale + 6)) < 1e-6, 'under its composter');
  assert.ok(Math.abs(two.y * scale + 6 + 18) < 1e-6, 'above its composter');
  assert.equal(one.x, two.x, 'each in the middle of its own');
});

test('a bed’s name gives way to the name of a composter that stands above the bed', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root'));
  const wide = { ...bed, xCm: 100, yCm: 200, widthCm: 300, lengthCm: 100 };
  const nameInside = () => globalThis.__focusShapeProps[wide.id].nameInside;
  await act(async () => root.render(createElement(EditedGarden, withComposters([], [wide]))));
  assert.equal(nameInside(), null, 'above the bed');
  // 30 cm above the bed: the composter's name fits between the two, where the bed's name would go.
  const above = { id: 'bin', name: 'Bin', shape: 'cube', sideCm: 50, xCm: 100, yCm: 120 };
  await act(async () => root.render(createElement(EditedGarden, withComposters([above], [wide]))));
  assert.ok(globalThis.__nameLabels.Bin.y > 0, 'the composter’s name is under it');
  assert.equal(nameInside(), 'top');
});

test('garden keyboard selection replaces the removed bed list and respects read-only and scoped editing', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root')),
    selected = [],
    opened = [];
  const other = { ...bed, id: 'other', xCm: 150 };
  const props = {
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [bed, other],
    handlers: { onMoveBed() {}, onResizeBed() {}, onEditBed: (id) => opened.push(id) },
  };
  const onSelect = (id) => selected.push(id);
  const render = ({ selectedId = null, ...mode }) =>
    act(async () => root.render(createElement(EditedGarden, { ...props, selection: { selectedId, onSelect }, mode })));
  const key = async (value, modifiers = {}) =>
    act(async () =>
      document
        .querySelector('[role="region"]')
        .dispatchEvent(
          new window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true, ...modifiers }),
        ),
    );
  await render({});
  await key('ArrowRight');
  assert.equal(selected.at(-1), bed.id);
  await render({ selectedId: bed.id });
  await key('ArrowRight');
  assert.equal(selected.at(-1), other.id);
  await render({ selectedId: other.id });
  await key('ArrowRight');
  assert.equal(selected.at(-1), bed.id);
  await key('Enter');
  assert.equal(opened.at(-1), other.id);
  await render({ selectedId: other.id, readOnly: true });
  await key('Enter');
  assert.equal(opened.length, 1);
  await render({ selectedId: other.id, correctionBedId: bed.id });
  await key('Enter');
  assert.equal(opened.length, 1);
  await render({ selectedId: other.id, readOnly: true, allowReadOnlyOpen: true });
  assert.equal(globalThis.__cameraShape.allowReadOnlyOpen, true);
  assert.equal(globalThis.__cameraShape.readOnly, true);
  await act(async () => globalThis.__focusOpen());
  assert.equal(opened.at(-1), other.id);
  assert.equal(opened.length, 2);
  await key('Enter');
  assert.equal(opened.length, 3);
  await key('Escape');
  assert.equal(selected.at(-1), null);
  const count = selected.length;
  await key('ArrowRight', { altKey: true });
  assert.equal(selected.length, count);
});

test('garden dimensions match the displayed axes and update with the layout', async () => {
  const container = document.getElementById('root');
  const root = createRoot(container);
  const props = {
    dimensions: { widthCm: 900, lengthCm: 350 },
    beds: [],
    selection: { selectedId: null, onSelect() {} },
    handlers: { onMoveBed() {}, onResizeBed() {}, onEditBed() {} },
    mode: { showDimensions: true },
  };
  const render = (overrides) => act(async () => root.render(createElement(EditedGarden, { ...props, ...overrides })));
  const labels = () => [...container.querySelectorAll('span')].map((label) => label.textContent);

  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  await render();
  assert.deepEqual(labels(), ['900 cm', '350 cm']);

  globalThis.__focusSize = { widthPx: 320, heightPx: 600 };
  await render({ dimensions: { widthCm: 900, lengthCm: 400 } });
  assert.deepEqual(labels(), ['400 cm', '900 cm']);
});

test('garden focus, zoom and fit retain the chosen bed, stable camera and model geometry in either rotation', async () => {
  for (const size of [
    { widthPx: 1000, heightPx: 600 },
    { widthPx: 320, heightPx: 600 },
  ]) {
    globalThis.__focusSize = size;
    const root = createRoot(document.getElementById('root')),
      writes = [];
    const props = {
      dimensions: { widthCm: 1000, lengthCm: 500 },
      handlers: {
        onMoveBed: (...args) => writes.push(args),
        onResizeBed: (...args) => writes.push(args),
        onEditBed() {},
      },
    };
    const onSelect = (id) => writes.push(id);
    const camera = cameraHandle();
    const render = ({ selectedId = bed.id, beds = [bed], resizing } = {}) =>
      act(async () =>
        root.render(
          createElement(EditedGarden, {
            ...props,
            beds,
            selection: { selectedId, onSelect },
            camera: { handle: camera },
            mode: { resizing },
          }),
        ),
      );
    await render();
    const fitted = cameraSnapshot();
    await act(async () => camera.focus(bed.id));
    const focused = cameraSnapshot();
    assert.ok(focused.scale > fitted.scale);
    assert.equal(focused.rotation, fitted.rotation);
    const center = focused.rotation
      ? { x: -(bed.yCm + bed.lengthCm / 2), y: bed.xCm + bed.widthCm / 2 }
      : { x: bed.xCm + bed.widthCm / 2, y: bed.yCm + bed.lengthCm / 2 };
    assert.equal(focused.x + center.x * focused.scale, size.widthPx / 2);
    assert.equal(focused.y + center.y * focused.scale, size.heightPx / 2);
    await render({ selectedId: null });
    assert.deepEqual(cameraSnapshot(), focused);
    await render({ beds: [{ ...bed, widthCm: bed.widthCm + 20 }], resizing: true });
    assert.deepEqual(cameraSnapshot(), focused);
    globalThis.__focusSize = { widthPx: size.widthPx + 100, heightPx: size.heightPx + 40 };
    await render();
    assert.equal(cameraSnapshot().x, focused.x + 50);
    assert.equal(cameraSnapshot().y, focused.y + 20);
    globalThis.__focusSize = size;
    await render();
    await act(async () => camera.zoomOut());
    assert.ok(cameraSnapshot().scale < focused.scale);
    await act(async () => camera.fit());
    assert.deepEqual(cameraSnapshot(), fitted);
    assert.deepEqual(writes, []);
    await unmount();
  }
});

// The drawing of a bed with one area, fitted. `wheel` and `press` send their event to the drawing
// and return it; `writes` holds whatever the drawing asked to select or to change.
async function fittedAreaDrawing() {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root')),
    writes = [];
  const camera = cameraHandle();
  await act(async () =>
    root.render(
      createElement(AreaPlanCanvas, {
        bed,
        plan: areaPlan(rows()),
        selection: { selectedId: 'area-a', onSelect: (id) => writes.push(id) },
        handlers: { onBounds: (...args) => writes.push(args) },
        camera: { handle: camera },
      }),
    ),
  );
  const wheel = async (values) => {
    const event = new window.WheelEvent('wheel', { clientX: 250, clientY: 200, cancelable: true, ...values });
    await act(async () => surface().dispatchEvent(event));
    return event;
  };
  const press = async (key, modifiers = {}) => {
    const event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers });
    await act(async () => surface().dispatchEvent(event));
    return event;
  };
  return { camera, writes, wheel, press, fitted: cameraSnapshot() };
}

test('scrolling moves the view at the same size: two fingers their way, a mouse wheel by lines, sideways with Shift', async () => {
  const { wheel, fitted } = await fittedAreaDrawing();
  // Two fingers down and to the right: the drawing goes up and to the left, at the same size.
  const scrolled = await wheel({ deltaX: 30, deltaY: 50 });
  assert.equal(scrolled.defaultPrevented, true, 'the page stays where it is');
  assert.deepEqual(cameraSnapshot(), { ...fitted, x: fitted.x - 30, y: fitted.y - 50 });
  // A mouse wheel counts lines, and with Shift it scrolls sideways.
  await wheel({ deltaY: 2, deltaMode: 1 });
  assert.deepEqual(cameraSnapshot(), { ...fitted, x: fitted.x - 30, y: fitted.y - 82 });
  await wheel({ deltaY: 40, shiftKey: true });
  assert.deepEqual(cameraSnapshot(), { ...fitted, x: fitted.x - 70, y: fitted.y - 82 });
});

test('a pinch on a trackpad zooms at the pointer', async () => {
  const { wheel } = await fittedAreaDrawing();
  // A pinch on a trackpad is a wheel with Ctrl held, in small steps: it zooms at the pointer.
  const beforePinch = cameraSnapshot();
  await wheel({ deltaY: -10, ctrlKey: true });
  const pinched = cameraSnapshot();
  assert.ok(Math.abs(pinched.scale / beforePinch.scale - Math.exp(0.1)) < 1e-10);
  assert.ok(Math.abs((250 - pinched.x) / pinched.scale - (250 - beforePinch.x) / beforePinch.scale) < 1e-10);
});

test('one turn of the wheel with Ctrl held never zooms more than about twice', async () => {
  const { wheel } = await fittedAreaDrawing();
  const before = cameraSnapshot();
  await wheel({ deltaY: -5000, ctrlKey: true });
  assert.ok(cameraSnapshot().scale / before.scale < 2, 'one turn of the wheel never zooms more than about twice');
});

test('Shift and an arrow move the view the arrow’s way, and the opposite arrows bring it back', async () => {
  const { press, fitted } = await fittedAreaDrawing();
  const right = await press('ArrowRight', { shiftKey: true });
  assert.equal(right.defaultPrevented, true);
  await press('ArrowDown', { shiftKey: true });
  assert.deepEqual(
    cameraSnapshot(),
    { ...fitted, x: fitted.x - 64, y: fitted.y - 64 },
    'the view goes the arrow’s way',
  );
  await press('ArrowLeft', { shiftKey: true });
  await press('ArrowUp', { shiftKey: true });
  assert.deepEqual(cameraSnapshot(), fitted);
});

test('plus and minus zoom as the zoom buttons do', async () => {
  const { camera, press, fitted } = await fittedAreaDrawing();
  // Plus and minus are the zoom buttons: about the middle. Plus is Shift and = on many keyboards.
  await press('+', { shiftKey: true });
  const byKey = cameraSnapshot();
  await act(async () => camera.fit());
  assert.deepEqual(cameraSnapshot(), fitted);
  await act(async () => camera.zoomIn());
  assert.deepEqual(byKey, cameraSnapshot());
  await press('-');
  assert.ok(Math.abs(cameraSnapshot().scale - fitted.scale) < 1e-10);
  await press('=');
  assert.ok(Math.abs(cameraSnapshot().scale - byKey.scale) < 1e-10);
});

test('a plus with Ctrl held is left to the browser, whose own zoom it is', async () => {
  const { press } = await fittedAreaDrawing();
  await press('+', { shiftKey: true });
  const byKey = cameraSnapshot();
  // A key with Ctrl or Cmd is the browser's, as its own zoom is.
  const browserZoom = await press('+', { ctrlKey: true });
  assert.equal(browserZoom.defaultPrevented, false);
  assert.ok(Math.abs(cameraSnapshot().scale - byKey.scale) < 1e-10);
});

test('moving and zooming the view, by the wheel or by the keys, selects nothing and changes no area', async () => {
  const { wheel, press, writes, fitted } = await fittedAreaDrawing();
  await wheel({ deltaX: 30, deltaY: 50 });
  await wheel({ deltaY: 2, deltaMode: 1 });
  await wheel({ deltaY: 40, shiftKey: true });
  await wheel({ deltaY: -10, ctrlKey: true });
  await press('ArrowRight', { shiftKey: true });
  await press('+', { shiftKey: true });
  await press('-');
  assert.notDeepEqual(cameraSnapshot(), fitted, 'the view did move');
  assert.deepEqual(writes, []);
});

// The garden's drawing with its one bed selected at 100, 50. `draw` shows it at a size; `press`
// sends a key with Alt held; `moved` is where the key asked to put the bed.
function selectedBedDrawing() {
  const moves = [];
  const root = createRoot(document.getElementById('root'));
  const draw = (sizePx, extra = {}) => {
    globalThis.__focusSize = sizePx;
    return act(async () =>
      root.render(
        createElement(EditedGarden, {
          dimensions: { widthCm: 1000, lengthCm: 500 },
          beds: [{ ...bed, xCm: 100, yCm: 50 }],
          selection: { selectedId: bed.id, onSelect() {} },
          handlers: { onMoveBed: (id, position) => moves.push([id, position]) },
          ...extra,
        }),
      ),
    );
  };
  const drawing = () => document.querySelector('[role="region"]');
  const press = async (key, modifiers = { altKey: true }) => {
    const event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers });
    await act(async () => drawing().dispatchEvent(event));
    return event;
  };
  const moved = async (key) => {
    moves.length = 0;
    await press(key);
    return moves[0]?.[1];
  };
  return { moves, draw, drawing, press, moved };
}

test('Alt and an arrow move the selected bed one grid step the arrow’s way', async () => {
  const { moves, draw, press, moved } = selectedBedDrawing();
  await draw({ widthPx: 1000, heightPx: 600 });
  assert.equal(cameraSnapshot().rotation, 0);
  assert.equal((await press('ArrowRight')).defaultPrevented, true);
  assert.deepEqual(moves, [[bed.id, { xCm: 105, yCm: 50 }]]);
  assert.deepEqual(await moved('ArrowLeft'), { xCm: 95, yCm: 50 });
  assert.deepEqual(await moved('ArrowUp'), { xCm: 100, yCm: 45 });
  assert.deepEqual(await moved('ArrowDown'), { xCm: 100, yCm: 55 });
});

test('the drawing of a garden that can be changed says that Alt with the arrow keys moves the selected bed', async () => {
  const { draw, drawing } = selectedBedDrawing();
  await draw({ widthPx: 1000, heightPx: 600 });
  assert.match(drawing().getAttribute('aria-label'), /Alt with the arrow keys moves the selected bed by 5 cm\. Shift/);
});

test('in a view turned a quarter, Alt and an arrow move the bed the arrow’s way on the screen', async () => {
  const { draw, moved } = selectedBedDrawing();
  // A view turned a quarter: the garden's length runs to the left and its width down.
  await draw({ widthPx: 320, heightPx: 600 });
  assert.equal(cameraSnapshot().rotation, 90);
  assert.deepEqual(await moved('ArrowRight'), { xCm: 100, yCm: 45 });
  assert.deepEqual(await moved('ArrowLeft'), { xCm: 100, yCm: 55 });
  assert.deepEqual(await moved('ArrowUp'), { xCm: 95, yCm: 50 });
  assert.deepEqual(await moved('ArrowDown'), { xCm: 105, yCm: 50 });
});

test('Alt moves no bed with another key or one more modifier, while Pan is on, or on a garden that is only read', async () => {
  const { moves, draw, drawing, press, moved } = selectedBedDrawing();
  await draw({ widthPx: 320, heightPx: 600 });
  assert.equal(await moved('Enter'), undefined);
  moves.length = 0;
  await press('ArrowRight', { altKey: true, shiftKey: true });
  await press('ArrowRight', { altKey: true, ctrlKey: true });
  await draw({ widthPx: 320, heightPx: 600 }, { camera: { panning: true } });
  const whilePanning = await press('ArrowRight');
  assert.equal(whilePanning.defaultPrevented, false);
  await draw({ widthPx: 320, heightPx: 600 }, { mode: { readOnly: true } });
  await press('ArrowRight');
  assert.deepEqual(moves, []);
  assert.doesNotMatch(drawing().getAttribute('aria-label'), /Alt/);
});

test('garden wheel, pinch and Pan never move or resize beds, including an interrupted handle drag and read-only history', async () => {
  globalThis.__focusSize = { widthPx: 320, heightPx: 600 };
  const root = createRoot(document.getElementById('root')),
    writes = [];
  const props = {
    dimensions: { widthCm: 1000, lengthCm: 500 },
    beds: [bed],
    selection: { selectedId: bed.id, onSelect: (id) => writes.push(id) },
    handlers: {
      onMoveBed: (...args) => writes.push(args),
      onResizeBed: (...args) => writes.push(args),
      onEditBed: (id) => writes.push(id),
    },
    mode: { resizing: true },
  };
  await act(async () => root.render(createElement(EditedGarden, props)));
  const gardenSurface = () => document.querySelector('[role="region"]');
  const gesture = (type, points) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', { value: points.map(([clientX, clientY]) => ({ clientX, clientY })) });
    gardenSurface().dispatchEvent(event);
  };
  const fitted = cameraSnapshot();
  assert.equal(fitted.rotation, 90);
  await act(async () =>
    gardenSurface().dispatchEvent(
      new window.WheelEvent('wheel', { deltaY: -100, clientX: 100, clientY: 200, metaKey: true, cancelable: true }),
    ),
  );
  const wheel = cameraSnapshot();
  assert.ok(wheel.scale > fitted.scale);
  const handle = globalThis.__focusHandles[0];
  await act(async () => handle.onDragStart());
  const node = { x: () => bed.xCm, y: () => bed.yCm, position() {} };
  globalThis.__cameraDragNodes = [{ stopDrag: () => handle.onDragEnd({ target: node }) }];
  await act(async () =>
    gesture('touchstart', [
      [100, 200],
      [200, 200],
    ]),
  );
  globalThis.__cameraDragNodes = [];
  await act(async () =>
    gesture('touchmove', [
      [80, 220],
      [280, 220],
    ]),
  );
  assert.ok(Math.abs(cameraSnapshot().scale - wheel.scale * 2) < 1e-10);
  await act(async () => gesture('touchend', []));
  assert.deepEqual(writes, []);
  await act(async () => root.render(createElement(EditedGarden, { ...props, camera: { panning: true } })));
  assert.equal(globalThis.__cameraShape.readOnly, true);
  assert.equal(globalThis.__focusHandles.length, 0);
  const beforePan = cameraSnapshot();
  await act(async () =>
    gardenSurface().dispatchEvent(
      new window.MouseEvent('mousedown', { button: 0, clientX: 100, clientY: 100, bubbles: true }),
    ),
  );
  await act(async () => window.dispatchEvent(new window.MouseEvent('mousemove', { clientX: 140, clientY: 125 })));
  await act(async () => window.dispatchEvent(new window.MouseEvent('mouseup')));
  assert.equal(cameraSnapshot().x, beforePan.x + 40);
  assert.equal(cameraSnapshot().y, beforePan.y + 25);
  const camera = cameraHandle();
  await act(async () =>
    root.render(
      createElement(EditedGarden, { ...props, camera: { handle: camera }, mode: { ...props.mode, readOnly: true } }),
    ),
  );
  await act(async () => camera.fit());
  assert.deepEqual(cameraSnapshot(), fitted);
  assert.equal(globalThis.__focusHandles.length, 0);
  assert.deepEqual(writes, []);
});

test('mixed canvas resizing preserves camera and patterns, shrinks neighbours and stops before rows fail', async () => {
  for (const size of [
    { widthPx: 1000, heightPx: 600 },
    { widthPx: 360, heightPx: 740 },
  ]) {
    globalThis.__focusSize = size;
    globalThis.__focusHandles = [];
    const root = createRoot(document.getElementById('root')),
      commits = [];
    const area = patternArea('in-row'),
      other = patternArea('alternating', { id: 'other', xCm: 100 });
    const plan = patternPlan(area, other),
      props = {
        bed: { ...bed, widthCm: 200 },
        plan,
        selection: { selectedId: area.id, onSelect() {} },
        handlers: {
          onBounds(id, bounds) {
            commits.push(bounds);
          },
        },
        mode: { resizing: true },
      };
    await act(async () => root.render(createElement(AreaPlanCanvas, props)));
    const camera = cameraSnapshot(),
      handle = globalThis.__focusHandles.find((item) => item.x === 100 && item.y === 100);
    assert.ok(handle);
    const node = {
      value: { x: 110, y: 100 },
      x() {
        return this.value.x;
      },
      y() {
        return this.value.y;
      },
      position(value) {
        this.value = value;
      },
    };
    await act(async () => {
      handle.onDragStart();
      handle.onDragMove({ target: node });
    });
    assert.equal(globalThis.__focusShapes[area.id].widthCm, 110);
    assert.equal(globalThis.__focusShapes.other.widthCm, 90);
    assert.deepEqual(cameraSnapshot(), camera);
    node.position({ x: 170, y: 100 });
    await act(async () => handle.onDragMove({ target: node }));
    assert.equal(globalThis.__focusShapes[area.id].widthCm, 110);
    assert.equal(node.x(), 110);
    await act(async () => handle.onDragEnd({ target: node }));
    assert.equal(commits.at(-1).widthCm, 110);
    assert.deepEqual(plan.areas[0].pattern, patternArea('in-row').pattern);
    await unmount();
  }
});

test('an area being moved keeps its shape where the drag started: a move is not drawn as a resize', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  globalThis.__focusShapes = {};
  const root = createRoot(document.getElementById('root'));
  const first = rows({ id: 'first', widthCm: 50, lengthCm: 80 }),
    second = rows({ id: 'second', xCm: 50, widthCm: 50, lengthCm: 80 });
  const props = {
    bed,
    plan: areaPlan(first, second),
    selection: { selectedId: first.id, onSelect() {} },
    handlers: { onBounds() {} },
  };
  await act(async () => root.render(createElement(AreaPlanCanvas, props)));
  const before = { ...globalThis.__focusShapes };
  const shape = globalThis.__focusShapeProps[first.id];
  await act(async () => {
    shape.onMovingChange(true);
    shape.onMovePreview({ ...before[first.id], yCm: before[first.id].yCm + 40 });
  });
  // Konva moves the dragged node itself: the moved area is drawn as a resize only while a handle is held.
  assert.deepEqual(globalThis.__focusShapes[first.id], before[first.id]);
  assert.deepEqual(globalThis.__focusShapes[second.id], before[second.id]);
  await act(async () => shape.onMovingChange(false));
  assert.deepEqual(globalThis.__focusShapes, before);
  await unmount();
});

test('a canvas drawn again on the same handle starts fitted, and one back from zero size keeps its view', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const handle = cameraHandle();
  const props = {
    dimensions: { widthCm: 1000, lengthCm: 500 },
    handlers: { onMoveBed() {}, onResizeBed() {}, onEditBed() {} },
    beds: [bed],
    selection: { selectedId: bed.id, onSelect() {} },
    camera: { handle },
  };
  const render = () => act(async () => root.render(createElement(EditedGarden, props)));
  let root = createRoot(document.getElementById('root'));
  await render();
  const fitted = cameraSnapshot();
  await act(async () => handle.focus(bed.id));
  assert.ok(cameraSnapshot().scale > fitted.scale);
  await unmount();
  root = createRoot(document.getElementById('root'));
  await render();
  assert.deepEqual(cameraSnapshot(), fitted, 'a new canvas starts fitted');
  await act(async () => handle.zoomIn());
  const zoomed = cameraSnapshot();
  assert.ok(zoomed.scale > fitted.scale, 'the canvas drawn again takes the moves');
  globalThis.__focusSize = { widthPx: 0, heightPx: 0 };
  await render();
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  await render();
  assert.deepEqual(cameraSnapshot(), zoomed, 'coming back from zero size keeps the view');
  await unmount();
});

test('Zoom in after Focus on a small bed in a large garden makes the plan larger', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const small = { ...bed, xCm: 1000, yCm: 1000, widthCm: 20, lengthCm: 20 };
  const props = {
    dimensions: { widthCm: 2000, lengthCm: 2000 },
    handlers: { onMoveBed() {}, onResizeBed() {}, onEditBed() {} },
    beds: [small],
    selection: { selectedId: small.id, onSelect() {} },
  };
  const camera = cameraHandle();
  const root = createRoot(document.getElementById('root'));
  await act(async () => root.render(createElement(EditedGarden, { ...props, camera: { handle: camera } })));
  await act(async () => camera.focus(small.id));
  const focused = cameraSnapshot().scale;
  await act(async () => camera.zoomIn());
  assert.ok(cameraSnapshot().scale >= focused, `${cameraSnapshot().scale} < ${focused}`);
  await unmount();
});

test('an area or a bed selected on a drawing is read aloud, with what it holds', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root'));
  const spoken = () => document.querySelector('[data-selection-status][aria-live="polite"]').textContent;
  const plan = areaPlan(rows({ id: 'first', widthCm: 50 }), rows({ id: 'second', xCm: 50, widthCm: 50 }));
  const showArea = (selectedId, selection = {}) =>
    act(async () =>
      root.render(createElement(AreaPlanCanvas, { bed, plan, selection: { selectedId, onSelect() {}, ...selection } })),
    );
  await showArea(null);
  assert.equal(spoken(), '');
  await showArea('second');
  assert.match(spoken(), /^Area 2 selected: [^,]+, \d+ rows?$/);
  assert.match(surface().getAttribute('aria-label'), /Enter opens its controls/);
  // Where Enter opens nothing, as on a phone, the drawing does not say that it does.
  await showArea('second', { enterOpens: false });
  assert.doesNotMatch(surface().getAttribute('aria-label'), /Enter/);
  assert.match(
    surface().getAttribute('aria-label'),
    /Arrow keys select an area, and Escape deselects\. Shift with the arrow keys moves the view; plus and minus zoom\.$/,
  );

  const dimensions = { widthCm: 500, lengthCm: 500 };
  const showBed = (selectedId) =>
    act(async () =>
      root.render(createElement(EditedGarden, { dimensions, beds: [bed], selection: { selectedId, onSelect() {} } })),
    );
  await showBed(null);
  assert.equal(spoken(), '');
  await showBed(bed.id);
  assert.match(spoken(), new RegExp(`^Selected bed: ${bed.name}, `));
});

test('the name of a drawing offers only what can be done on it', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root'));
  const name = () => document.querySelector('[data-editor-drawing]').getAttribute('aria-label');
  const selection = { selectedId: null, onSelect() {} };
  const shown = { dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed], selection, mode: { readOnly: true } };
  await act(async () => root.render(createElement(EditedGarden, { ...shown, handlers: { onEditBed() {} } })));
  assert.match(name(), /Inspect bed/);
  await act(async () => root.render(createElement(EditedGarden, shown)));
  assert.doesNotMatch(name(), /Inspect bed/, 'a preview opens no bed');

  const plan = { bed, plan: areaPlan(rows({ id: 'area' })), selection, handlers: {} };
  await act(async () => root.render(createElement(AreaPlanCanvas, { ...plan, camera: { panning: false } })));
  assert.match(name(), /Arrow keys/);
  await act(async () => root.render(createElement(AreaPlanCanvas, { ...plan, camera: { panning: true } })));
  assert.doesNotMatch(name(), /Arrow keys/, 'the keys select nothing while the view is moved');
});

test('a garden drawing with nothing around it is read-only', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root'));
  const props = { dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed], selectedId: bed.id, onSelect() {} };
  await act(async () => root.render(createElement(GardenCanvas, props)));
  assert.equal(globalThis.__cameraShape.readOnly, true, 'the bed cannot be moved');
  assert.equal(globalThis.__focusOpen, undefined, 'and does not open');
  assert.match(document.querySelector('[data-editor-drawing]').getAttribute('aria-label'), /^Recorded garden/);
});

test('an edit of the selected area or bed is not read aloud as a new selection', async () => {
  globalThis.__focusSize = { widthPx: 1000, heightPx: 600 };
  const root = createRoot(document.getElementById('root'));
  const spoken = () => document.querySelector('[data-selection-status]').textContent;
  const area = rows({ id: 'first', widthCm: 50 });
  const showArea = (shown) =>
    act(async () =>
      root.render(
        createElement(AreaPlanCanvas, {
          bed,
          plan: areaPlan(shown),
          selection: { selectedId: 'first', onSelect() {} },
        }),
      ),
    );
  await showArea(area);
  const first = spoken();
  await showArea({ ...area, kind: 'unplanted' });
  assert.equal(spoken(), first);
});

test('the line over a drawing names the gestures of the screen, and the button as it is written', async (t) => {
  const line = async () => {
    const root = createRoot(document.getElementById('root'));
    globalThis.__focusSize = { widthPx: 600, heightPx: 400 };
    await act(async () =>
      root.render(
        createElement(AreaPlanCanvas, {
          bed,
          plan: areaPlan(rows({ id: 'an-area' })),
          selection: { selectedId: null, onSelect() {} },
          handlers: { onBounds() {} },
        }),
      ),
    );
    const said = [...document.querySelectorAll('p')]
      .map((item) => item.textContent)
      .find((text) => text.includes('zoom'));
    await unmount();
    return said;
  };
  assert.equal(await line(), 'Scroll to move the view · Pinch or Ctrl + wheel to zoom');
  t.after(emulatePhone());
  assert.equal(await line(), 'Pinch to zoom · Pan view to move');
});

// A bed with one area planted in three turns (Lettuce) and one planted at once (Bean).
function turnsAndWhole() {
  globalThis.__focusSize = { widthPx: 500, heightPx: 660 };
  const container = document.getElementById('root');
  const root = createRoot(container);
  const crop = (id, name) => ({ ...rows().pattern.crop, id, name });
  const plan = areaPlan(
    rows({ id: 'one', lengthCm: 100, crop: crop('l', 'Lettuce'), succession: { turns: 3 } }),
    rows({ id: 'two', yCm: 100, lengthCm: 100, crop: crop('b', 'Bean') }),
  );
  return {
    container,
    plan,
    root,
    written: () => [...container.querySelectorAll('span')].map((label) => label.textContent),
    show: (selectedId) =>
      act(async () =>
        root.render(createElement(AreaPlanCanvas, { bed, plan, selection: { selectedId, onSelect() {} } })),
      ),
  };
}

test('an area planted in turns is marked before its name, on the bed and on the garden', async () => {
  const { plan, root, show, written } = turnsAndWhole();
  await show('two');
  assert.deepEqual(written().slice(0, 2), ['↻\u00a0Lettuce', 'Bean']);
  const look = { pixelsPerCm: 1, dark: false, cameraRotationDeg: 0 };
  await act(async () => root.render(createElement(BedPlantingMarks, { bed: { ...bed, areaPlan: plan }, look })));
  assert.deepEqual(written(), ['↻\u00a0Lettuce', 'Bean'], 'on the garden drawing too');
});

test('an area planted in turns says in how many once it is selected, and not before', async () => {
  const { container, show } = turnsAndWhole();
  await show('two');
  assert.doesNotMatch(container.textContent, /Planted in/);
  await show('one');
  assert.match(container.querySelector('header').textContent, /Planted in 3 turns/);
  assert.match(container.querySelector('[data-selection-status]').textContent, /, Planted in 3 turns$/);
});

// The drawing of a bed whose one area is planted in three turns: `show` draws the area with the
// values given, in the mode given, and `numbers` reads the numbers written on its places.
function areaInTurns() {
  globalThis.__focusSize = { widthPx: 500, heightPx: 660 };
  const container = document.getElementById('root');
  const root = createRoot(container);
  const area = (values) => rows({ id: 'one', lengthCm: 100, succession: { turns: 3 }, ...values });
  return {
    numbers: () =>
      [...container.querySelectorAll('span')].map((label) => label.textContent).filter((text) => /^\d+$/.test(text)),
    show: (values, mode) =>
      act(async () =>
        root.render(
          createElement(AreaPlanCanvas, {
            bed,
            plan: areaPlan(area(values)),
            selection: { selectedId: 'one', onSelect() {} },
            mode,
          }),
        ),
      ),
  };
}

test('the turns of a selected area are numbered on its plants, on those that stand only', async () => {
  const { numbers, show } = areaInTurns();
  await show({});
  const whole = numbers();
  assert.ok(whole.length > 3, 'the fixture has more plants than turns');
  assert.deepEqual([...new Set(whole)].sort(), ['1', '2', '3']);
  // One plant in the ground, as after the first turn of a small area.
  await show({ occupiedPlantPositions: ['0:0:0'] });
  assert.deepEqual(numbers(), ['1'], 'a draft numbers the plants that stand');
});

test('a drawing of the recorded garden numbers the turns on every place, and none on an area planted at once', async () => {
  const { numbers, show } = areaInTurns();
  await show({});
  const whole = numbers();
  await show({ occupiedPlantPositions: ['0:0:0'] }, { readOnly: true, recorded: true });
  assert.deepEqual(numbers(), whole, 'the recorded garden numbers the places still to plant too');
  await show({ occupiedPlantPositions: [] }, { readOnly: true, recorded: true });
  assert.deepEqual(numbers(), whole, 'and those of an area with nothing in the ground yet');
  await show({ occupiedPlantPositions: ['0:0:0'], succession: undefined }, { readOnly: true, recorded: true });
  assert.deepEqual(numbers(), [], 'an area planted at once has no numbers');
});

test('while plants are picked, a tap picks the plant under it in any area, or goes to the area without one', async () => {
  globalThis.__focusSize = { widthPx: 500, heightPx: 660 };
  const root = createRoot(document.getElementById('root'));
  const near = patternArea('single', { id: 'near', lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const far = patternArea('single', { id: 'far', yCm: 100, lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const plan = patternPlan(near, far);
  const chosen = [];
  const toggled = [];
  const selection = { selectedId: 'near', keyboard: true, onSelect: (id) => chosen.push(id) };
  const plantSelection = { picked: new Map(), onToggle: (plant) => toggled.push(plant) };
  const mode = { readOnly: true };
  await act(async () => root.render(createElement(AreaPlanCanvas, { bed, plan, selection, mode, plantSelection })));
  const guides = () => document.querySelectorAll('[data-guides]').length;
  assert.equal(guides(), 0, 'no distance covers a plant');
  const { x, y, scaleX } = globalThis.__focusLayer;
  const tapAt = (xCm, yCm) => {
    const target = { getStage: () => ({ getPointerPosition: () => ({ x: x + xCm * scaleX, y: y + yCm * scaleX }) }) };
    act(() => globalThis.__stageTap({ target }));
  };
  const [first] = previewPlan(plan, bed).areas.get('near').points;
  tapAt(first.xCm, first.yCm);
  tapAt(first.xCm, first.yCm + 100);
  assert.deepEqual(toggled, [
    { areaId: 'near', positionId: '0:0:0' },
    { areaId: 'far', positionId: '0:0:0' },
  ]);
  assert.deepEqual(chosen, [], 'the drawing does not move away from the plants');
  tapAt(95, 190);
  assert.deepEqual(chosen, ['far']);
  // The shape of an area hears the same tap, which the drawing has already answered.
  globalThis.__focusShapeProps.far.onSelect(true);
  assert.deepEqual(chosen, ['far']);
  assert.equal(toggled.length, 2);
  await act(async () => root.render(createElement(AreaPlanCanvas, { bed, plan, selection, mode })));
  assert.equal(guides(), 1);
});

// A bed of three areas: Tomato, Bean, and a strip of Leek too narrow for its name. `chosen` holds
// the areas the drawing asked to select, and `draw` shows the bed with the selection it is given.
function namedAreas() {
  globalThis.__focusSize = { widthPx: 500, heightPx: 660 };
  const container = document.getElementById('root');
  const root = createRoot(container);
  const crop = (id, name) => ({ ...rows().pattern.crop, id, name });
  const plan = areaPlan(
    rows({ id: 'one', lengthCm: 100, crop: crop('t', 'Tomato') }),
    rows({ id: 'two', yCm: 100, lengthCm: 90, crop: crop('b', 'Bean') }),
    rows({ id: 'strip', yCm: 190, lengthCm: 5, rowCount: 1, crop: crop('l', 'Leek') }),
  );
  const chosen = [];
  return {
    plan,
    root,
    chosen,
    labels: () => [...container.querySelectorAll('span')],
    written: () => [...container.querySelectorAll('span')].map((label) => label.textContent),
    draw: (selection) =>
      act(async () =>
        root.render(
          createElement(AreaPlanCanvas, { bed, plan, selection: { onSelect: (id) => chosen.push(id), ...selection } }),
        ),
      ),
  };
}

test('each area shows its crop on the bed, outside the bed where it is too narrow, whether an area is selected or not', async () => {
  const { draw, written } = namedAreas();
  await draw({ selectedId: null });
  assert.deepEqual(written(), ['Tomato', 'Bean', 'Leek'], 'an area too narrow for its name has it outside the bed');
  await draw({ selectedId: 'one' });
  assert.deepEqual(written(), ['Tomato', 'Bean', 'Leek']);
});

test('the selected area has its name the other way round', async () => {
  const { draw, labels } = namedAreas();
  await draw({ selectedId: 'one' });
  const fills = labels().map((label) => label.dataset.fill);
  assert.notEqual(fills[0], fills[1], 'the selected area has its name the other way round');
});

test('a tap on the name of an area selects its area, and the drawing hears no tap of its own', async () => {
  const { draw, chosen } = namedAreas();
  await draw({ selectedId: 'one' });
  const [first, second, strip] = globalThis.__tapGroups.slice(-3);
  assert.deepEqual([first.listening, second.listening, strip.listening], [true, true, true]);
  const tap = {};
  second.onTap(tap);
  assert.equal(tap.cancelBubble, true, 'the drawing hears no tap of its own');
  assert.deepEqual(chosen, ['two']);
});

test('an area chosen with others is outlined over its mulch, inside its own edges', async () => {
  const { draw } = namedAreas();
  globalThis.__outlines = [];
  await draw({ selectedId: 'one', chosenIds: ['one'], onSelectAlso() {} });
  const { __outlines: outlines } = globalThis;
  delete globalThis.__outlines;
  assert.ok(outlines.length > 0, 'the chosen area is outlined over its mulch');
  assert.ok(
    outlines.every(({ y, height }) => y > 0 && y + height < 100),
    'inside its own edges, and no other area',
  );
});

test('a click on the name of an area with Shift or Cmd held adds its area to the chosen ones', async () => {
  const { draw, chosen } = namedAreas();
  const also = [];
  await draw({ selectedId: 'one', chosenIds: ['one'], onSelectAlso: (id) => also.push(id) });
  const [, name] = globalThis.__tapGroups.slice(-3);
  name.onClick({ evt: { shiftKey: true } });
  name.onClick({ evt: { metaKey: true } });
  name.onClick({ evt: {} });
  assert.deepEqual([also, chosen], [['two', 'two'], ['two']], 'with Shift or Cmd held the area is added');
});

test('the garden shows the crop of each area that has room for its name', async () => {
  const { plan, root, written } = namedAreas();
  const look = { pixelsPerCm: 1, dark: false, cameraRotationDeg: 0 };
  await act(async () => root.render(createElement(BedPlantingMarks, { bed: { ...bed, areaPlan: plan }, look })));
  assert.deepEqual(written(), ['Tomato', 'Bean'], 'the garden shows nothing where there is no room');
});
