import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { classHidden } from '../../support/ui/dom.mjs';
import {
  cameraMoves,
  canvasProps,
  BedForm,
  BedShape,
  GardenGrid,
  act,
  button,
  choose,
  click,
  createElement,
  createRoot,
  openBed,
  readCatalogueAgain,
  root,
  selectArea,
  setRoot,
  type,
  useBedEditor,
  WorkspaceNavigationProvider,
} from '../../support/ui/layout-editor.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

test('Edit bed opens a dedicated non-modal screen and its controls keep the drawing mounted', async () => {
  await openBed();
  assert.ok(document.querySelector('main [data-testid="bed-canvas"]'));
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.querySelector('h1').textContent, bed.name);
  assert.equal(document.activeElement, document.querySelector('h1'));
  const rail = button('Resize area').parentElement.parentElement;
  assert.ok(rail.contains(button('Add area')));
  assert.ok(rail.contains(button('Settings')));
  await click('Settings');
  assert.ok(document.getElementById('bed-name'));
  assert.equal(document.getElementById('bed-inspector').tagName, 'ASIDE');
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  await click('Summary');
  assert.ok(document.querySelector('aside[aria-label="Bed summary"]'));
  assert.equal(document.querySelector('input[type="checkbox"]'), null);
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  await click('Back to garden');
  assert.ok(button('Select fixture bed'));
});

test('valid bed edits autosave by default, while incomplete fields protect navigation and reload', async () => {
  await openBed();
  await click('Add area');
  assert.equal(button('Apply plan'), undefined);
  assert.equal(globalThis.__fixture.saves.length, 1);
  assert.doesNotMatch(document.body.textContent, /All changes saved|Saving…/);
  await type('planting-plant-spacing', '');
  const warning = new window.Event('beforeunload', { cancelable: true });
  window.dispatchEvent(warning);
  assert.equal(warning.defaultPrevented, true);
  await click('Back to garden');
  assert.ok(document.querySelector('section[aria-label="Unapplied area changes"]'));
  assert.equal(document.querySelector('dialog'), null);
  await click('Keep editing');
  assert.match(document.body.textContent, /Enter a distance above 0 cm\./);
  await click('Back to garden');
  await click('Discard and return');
  assert.ok(button('Select fixture bed'));
  assert.equal(globalThis.__fixture.saves.length, 1);
  await click('Edit bed');
  assert.equal(canvasProps().plan.areas[0].pattern.plantSpacingCm, 30);
});

test('returning from the bed editor waits for its pending automatic save', async () => {
  await openBed();
  let complete;
  globalThis.__fixture.save = () =>
    new Promise((resolve) => {
      complete = resolve;
    });
  await click('Add area');
  assert.equal(globalThis.__fixture.saves[0].beds[0].areaPlan.areas.length, 1);
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  await click('Back to garden');
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'), 'pending save keeps the editor visible');
  await act(async () => complete());
  assert.ok(button('Select fixture bed'));
});

test('failed automatic saves keep the editor and its latest data available for retry', async () => {
  await openBed();
  globalThis.__fixture.failing('saveGarden', Error('Offline fixture'));
  await click('Add area');
  await type('planting-row-count', '3');
  await click('Back to garden');
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  assert.match(document.body.textContent, /not saved|Check your connection/);
  globalThis.__fixture.save = async () => {};
  await click('Retry save');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].rowCount, 3);
  await click('Back to garden');
  assert.ok(button('Edit bed'));
});

test('garden Delete and Backspace shortcuts stay inactive while editing a bed', async () => {
  await openBed();
  await act(async () => {
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
  });
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('bed name and size save atomically with resized areas and reject insufficient plant space', async () => {
  await openBed();
  await click('Settings');
  await type('bed-name', 'Renamed bed');
  await click('Save bed');
  assert.equal(document.querySelector('h1').textContent, 'Renamed bed');
  assert.equal(globalThis.__fixture.saves[0].beds[0].name, 'Renamed bed');
  await click('Add area');
  await click('Settings');
  await type('bed-width', '95');
  await click('Save bed');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].widthCm, 95);
  assert.equal(canvasProps().plan.areas[0].widthCm, 95);
  const count = globalThis.__fixture.saves.length;
  await type('bed-width', '30');
  await click('Save bed');
  assert.match(document.body.textContent, /more space/);
  assert.equal(globalThis.__fixture.saves.length, count);
});

test('refreshing planting references preserves the draft without offering catalogue management', async () => {
  await openBed();
  await click('Add area');
  await selectArea();
  assert.equal(button('Plant catalogue'), undefined);
  await readCatalogueAgain();
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas.length, 1);
  await selectArea();
  await click('Remove selected area');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
});

test('bed grid repeats every 5 cm and remains transparent above planting-area fills in both themes', async () => {
  const prototype = window.HTMLCanvasElement.prototype;
  const original = prototype.getContext,
    previousMatrix = globalThis.DOMMatrix;
  let fills = 0,
    strokes = 0,
    scale;
  prototype.getContext = () => ({
    fillRect() {
      fills++;
    },
    strokeRect() {
      strokes++;
    },
  });
  globalThis.DOMMatrix = class {
    scale(value) {
      scale = value;
      return this;
    }
  };
  try {
    setRoot(createRoot(document.getElementById('root')));
    for (const dark of [false, true]) {
      await act(async () =>
        root.render(createElement(GardenGrid, { widthCm: 100, lengthCm: 200, pixelsPerCm: 1, dark, surface: 'bed' })),
      );
      assert.equal(globalThis.__gridShape.listening, false);
      let destination;
      globalThis.__gridShape.sceneFunc({
        createPattern: () => ({ setTransform() {} }),
        setAttr() {},
        fillRect(...values) {
          destination = values;
        },
      });
      assert.equal(scale, 5 / 64);
      assert.deepEqual(destination, [0, 0, 100, 200]);
    }
    assert.equal(fills, 0, 'bed overlay does not repaint the soil or areas');
    assert.equal(strokes, 2);
  } finally {
    prototype.getContext = original;
    globalThis.DOMMatrix = previousMatrix;
  }
});

test('desktop double-click opens any selected area in the shared editor', async () => {
  await openBed();
  await click('Back to garden');
  await act(async () => canvasProps('garden').handlers.onEditBed(bed.id));
  await click('Add area');
  const id = canvasProps().plan.areas[0].id;
  await act(async () => {
    canvasProps().selection.onSelect(id);
    canvasProps().handlers.onOpenArea({ kind: 'planting', id });
  });
  assert.ok(button('Back to garden'));
  await choose('area-kind', 'broadcast');
  await type('broadcast-density', '10');
  await click('Add mulch layer');
  assert.deepEqual(cameraMoves(), [{ action: 'focus', targetId: id }], 'the edits leave the camera alone');
  assert.equal(canvasProps().plan.areas[0].kind, 'broadcast');
});

test('the Konva bed surface opens on double-click and allows explicit read-only navigation without dragging', async () => {
  setRoot(createRoot(document.getElementById('root')));
  let opened = 0;
  const props = {
    bed,
    room: { garden: { widthCm: 500, lengthCm: 500 }, beds: [bed] },
    look: { dark: false, selected: false, pixelsPerCm: 1 },
    access: {},
    handlers: {
      onMove() {},
      onSelect() {},
      onOpen() {
        opened++;
      },
      onMovingChange() {},
      onMovePreview() {},
    },
  };
  await act(async () => root.render(createElement(BedShape, props)));
  assert.equal(globalThis.__shapeGroup.onDblTap, undefined, 'touch keeps the existing explicit editor buttons');
  await act(async () => globalThis.__shapeGroup.onDblClick());
  assert.equal(opened, 1);
  await act(async () => root.render(createElement(BedShape, { ...props, access: { readOnly: true } })));
  await act(async () => globalThis.__shapeGroup.onDblClick());
  assert.equal(opened, 1);
  await act(async () =>
    root.render(createElement(BedShape, { ...props, access: { readOnly: true, allowReadOnlyOpen: true } })),
  );
  assert.equal(globalThis.__shapeGroup.draggable, false);
  await act(async () => globalThis.__shapeGroup.onDblClick());
  assert.equal(opened, 2);
});

test('switching palette preserves selected areas and incomplete edits without saving a garden change', async () => {
  await openBed();
  await click('Add area');
  await type('planting-row-count', '3');
  await type('planting-plant-spacing', '');
  const fixture = globalThis.__fixture,
    writes = fixture.saves.length,
    id = canvasProps().selection.selectedId;
  const toggle = button('Switch to light mode') ?? button('Switch to dark mode');
  assert.ok(toggle);
  const previous = document.documentElement.dataset.theme;
  await act(async () => toggle.click());
  assert.notEqual(document.documentElement.dataset.theme, previous);
  assert.equal(fixture.saves.length, writes);
  assert.equal(canvasProps().selection.selectedId, id);
  assert.equal(document.getElementById('planting-row-count').value, '3');
  assert.equal(document.getElementById('planting-plant-spacing').value, '');
  assert.match(document.body.textContent, /Enter a distance above 0 cm\./);
});

// A bed of one area open with no area selected; answers the id of the area.
async function openWithNoneSelected() {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { selectArea: false });
  return canvasProps().plan.areas[0].id;
}

test('a bed opens without a selected area: no fields of an area, Resize area and Focus area off', async () => {
  await openWithNoneSelected();
  assert.equal(button('Areas'), undefined);
  assert.equal(button('Edit selected area'), undefined);
  assert.equal(document.getElementById('planting-row-count'), null);
  assert.equal(canvasProps().selection.selectedId, null);
  assert.equal(button('Resize area').disabled, true);
  assert.equal(button('Focus area').disabled, true);
});

test('an area selected by a drag leaves the bed settings open, and a click on it puts its fields in their place', async () => {
  const areaId = await openWithNoneSelected();
  await click('Settings');
  await act(async () => canvasProps().selection.onSelect(areaId, { openDetails: false }));
  assert.ok(document.getElementById('bed-name'));
  assert.equal(document.getElementById('planting-row-count'), null, 'drag selection does not open controls');
  await selectArea();
  assert.ok(document.getElementById('planting-row-count'));
  assert.equal(document.getElementById('bed-name'), null);
});

test('a click on an area puts its fields in place of the summary, in the panel that follows the drawing', async () => {
  const areaId = await openWithNoneSelected();
  await click('Summary');
  assert.equal(document.getElementById('planting-row-count'), null);
  await selectArea(areaId);
  const inspector = document.getElementById('bed-inspector');
  const canvas = document.querySelector('[data-testid="bed-canvas"]');
  assert.ok(inspector.contains(document.getElementById('planting-row-count')));
  assert.ok(!classHidden(inspector));
  assert.ok(canvas.compareDocumentPosition(inspector) & window.Node.DOCUMENT_POSITION_FOLLOWING);
});

test('Close hides the panel of an area and gives the focus to the drawing, and a click on the area shows it again', async () => {
  const areaId = await openWithNoneSelected();
  await selectArea(areaId);
  await click('Close');
  assert.ok(classHidden(document.getElementById('bed-inspector')));
  assert.equal(document.activeElement.id, 'bed-area-canvas');
  await selectArea();
  assert.ok(!classHidden(document.getElementById('bed-inspector')));
});

test('the fields of an area go when the area is deselected', async () => {
  const areaId = await openWithNoneSelected();
  await selectArea(areaId);
  await act(async () => canvasProps().selection.onSelect(null));
  assert.equal(document.getElementById('planting-row-count'), null);
});

test('a bed left with an area selected opens again with none', async () => {
  const areaId = await openWithNoneSelected();
  await selectArea(areaId);
  await click('Back to garden');
  await click('Edit bed');
  assert.equal(canvasProps().selection.selectedId, null);
});

test('bed More uses the name and dimensions only in its dialog title', async () => {
  await openBed();
  await click('Back to garden');
  await click('More bed actions');
  const dialog = document.querySelector('dialog');
  assert.equal(dialog.querySelector('h2').textContent, `${bed.name} · ${bed.widthCm} × ${bed.lengthCm} cm`);
  assert.equal(dialog.textContent.split(bed.name).length - 1, 1);
});

test('after an area is removed, the arrow keys to another area keep the bed summary', async () => {
  const second = rows({ id: 'area-b', yCm: 80, lengthCm: 80 });
  await openBed({ ...bed, areaPlan: areaPlan(rows(), second) });
  assert.ok(document.getElementById('planting-crop'), 'a selected area shows its fields');
  document.querySelector('[data-testid="bed-canvas"]').focus();
  await act(async () =>
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  assert.equal(canvasProps().plan.areas.length, 1);
  assert.equal(document.getElementById('planting-crop'), null);
  await act(async () => canvasProps().selection.onSelect(second.id, { openDetails: false }));
  assert.equal(canvasProps().selection.selectedId, second.id);
  assert.equal(document.getElementById('planting-crop'), null, 'the arrow keys do not change the panel');
});

test('a resize from the bed settings is one Undo step, and the area added before it can still be undone', async () => {
  await openBed();
  const before = canvasProps().plan.areas.length;
  await click('Add area');
  assert.equal(canvasProps().plan.areas.length, before + 1);
  const added = structuredClone(canvasProps().plan);
  await click('Settings');
  await type('bed-width', '95');
  await click('Save bed');
  const saved = () => globalThis.__fixture.saves.at(-1).beds[0];
  assert.equal(saved().widthCm, 95);
  assert.equal(button('Undo').disabled, false, 'the resize can be undone');
  await click('Undo');
  assert.equal(saved().widthCm, bed.widthCm, 'Undo restores the size');
  assert.deepEqual(saved().areaPlan, added, 'and the plan from before the resize');
  assert.deepEqual(canvasProps().plan, added);
  await click('Undo');
  assert.equal(canvasProps().plan.areas.length, before, 'the added area can be undone too');
  await click('Redo');
  await click('Redo');
  assert.equal(saved().widthCm, 95, 'Redo resizes again');
  assert.equal(canvasProps().plan.areas[0].widthCm, 95);
});

test('a resize that changes no area adds no Undo step, and a later Undo keeps the new size', async () => {
  await openBed({ ...bed, areaPlan: areaPlan() });
  await click('Settings');
  await type('bed-width', '95');
  await click('Save bed');
  const saved = () => globalThis.__fixture.saves.at(-1).beds[0];
  assert.equal(saved().widthCm, 95);
  assert.equal(button('Undo').disabled, true, 'an empty plan has nothing to undo');
  await click('Add area');
  assert.equal(canvasProps().plan.areas.length, 1);
  await click('Undo');
  assert.equal(canvasProps().plan.areas.length, 0);
  assert.equal(saved().widthCm, 95, 'Undo of the area keeps the new size');
});

test('with a save conflict, the keyboard still selects areas on the drawing', async () => {
  await openBed();
  globalThis.__fixture.gardenConflict = true;
  await click('Add area');
  assert.match(document.body.textContent, /Someone changed this\. Reload and try again\./);
  assert.equal(canvasProps().mode.readOnly, true);
  assert.equal(canvasProps().selection.keyboard, true, 'the arrow keys still move the selection');
});

test('a bed drawn again lists no camera move of the one before it', async () => {
  await openBed();
  await click('Zoom in');
  assert.deepEqual(cameraMoves(), [{ action: 'zoom-in' }]);
  await click('Back to garden');
  await click('Edit bed');
  assert.deepEqual(cameraMoves(), [], 'the bed is drawn again and has moved nothing');
});

test('with a save conflict, every bed edit waits for Reload while the camera still moves', async () => {
  await openBed();
  globalThis.__fixture.gardenConflict = true;
  await click('Add area');
  assert.match(document.body.textContent, /Someone changed this\. Reload and try again\./);
  const saved = globalThis.__fixture.saves.length;
  for (const label of ['Add area', 'Split selected area', 'Remove selected area', 'Add mulch layer', 'Resize area'])
    assert.equal(button(label)?.matches(':disabled') ?? true, true, `${label} waits for Reload`);
  assert.ok(document.getElementById('planting-row-count').matches(':disabled'), 'area fields wait for Reload');
  assert.equal(canvasProps().mode.readOnly, true, 'areas cannot be moved on the drawing');
  for (const label of ['Zoom in', 'Zoom out', 'Fit bed', 'Pan view'])
    assert.equal(button(label).disabled, false, label);
  await click('Zoom in');
  assert.deepEqual(cameraMoves(), [{ action: 'zoom-in' }]);
  assert.equal(globalThis.__fixture.saves.length, saved, 'nothing more is sent');
});

test('the bed form follows a bed read again, name included, and its name stops at 100 characters', async () => {
  setRoot(createRoot(document.getElementById('root')));
  const show = (shown) =>
    act(async () =>
      root.render(
        inWorkspace({ WorkspaceNavigationProvider }, createElement(BedForm, { bed: shown, onSave: () => null })),
      ),
    );
  await show(bed);
  const name = document.getElementById('bed-name');
  await show({ ...bed, name: 'Renamed elsewhere', widthCm: bed.widthCm + 10 });
  assert.equal(name.value, 'Renamed elsewhere');
  assert.equal(document.getElementById('bed-width').value, String(bed.widthCm + 10));
  assert.equal(name.maxLength, 100);
});

test('after a refused action, a plan that stops saving still says why', async () => {
  await openBed();
  await click('Add area');
  await click('Add area');
  const bar = () => document.querySelector('[data-testid="bed-notice"]').textContent;
  assert.match(bar(), /No free space/);
  await selectArea();
  await type('planting-row-count', '60');
  assert.match(bar(), /No free space.*does not fit/);
});

test('a plan the garden refuses stays unsaved with its reason, and Undo and Redo offer it again', async () => {
  const offered = [];
  let refusal = { key: 'editor.areaPositionBlocked' };
  function Harness() {
    globalThis.__planEditor = useBedEditor({
      bed: { ...bed, areaPlan: areaPlan(rows()) },
      onSavePlan: (plans) => {
        offered.push(plans.areaPlan.areas[0].name);
        return refusal;
      },
      beforeLeaving: async () => null,
      onBack() {},
    });
    return null;
  }
  setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(createElement(Harness)));
  const editor = () => globalThis.__planEditor;
  await act(async () => editor().act.updateArea('area-a', { name: 'North' }));
  assert.deepEqual(offered, ['North']);
  assert.match(editor().plan.error, /would overlap an area/);
  assert.equal(editor().plan.dirty, true);
  await act(async () => editor().act.selectArea('area-a'));
  assert.deepEqual(offered, ['North'], 'a plan already refused is not offered again by itself');
  await act(async () => editor().act.addArea());
  assert.match(editor().plan.error, /space/i, 'a full bed refuses another area');
  assert.deepEqual(offered, ['North'], 'nor by an action refused for its own reason');
  await act(async () => editor().history.undo());
  assert.deepEqual(offered, ['North'], 'the plan opened is the one saved');
  assert.equal(editor().plan.dirty, false);
  await act(async () => editor().history.redo());
  assert.deepEqual(offered, ['North', 'North']);
  assert.match(editor().plan.error, /would overlap an area/);
  assert.equal(editor().plan.dirty, true);
  refusal = null;
  await act(async () => editor().act.updateArea('area-a', { name: 'East' }));
  assert.deepEqual(offered.at(-1), 'East');
  assert.equal(editor().plan.error, '');
  assert.equal(editor().plan.dirty, false);
  await act(async () => editor().act.updateArea('area-a', { name: 'West', widthCm: bed.widthCm + 50 }));
  assert.deepEqual(offered.at(-1), 'East', 'a plan that does not fit the bed is not offered');
  assert.equal(editor().plan.dirty, true);
  assert.ok(editor().plan.validationError);
});

test('an edit back to the saved plan keeps the problem shown', async () => {
  await openBed();
  await click('Add area');
  await type('planting-row-count', '0');
  await click('Add area');
  const bar = () => document.querySelector('[data-testid="bed-notice"]').textContent;
  assert.match(bar(), /No free space/);
  await type('planting-row-count', '2');
  assert.match(bar(), /No free space/);
});

test('two changes in one action reach the garden as the plan the editor shows', async () => {
  const offered = [];
  function Harness() {
    globalThis.__planEditor = useBedEditor({
      bed: { ...bed, areaPlan: areaPlan(rows({ lengthCm: 100 }), rows({ id: 'area-b', yCm: 100, lengthCm: 100 })) },
      onSavePlan: (plans) => {
        offered.push(structuredClone(plans.areaPlan));
        return null;
      },
      beforeLeaving: async () => null,
      onBack() {},
    });
    return null;
  }
  setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(createElement(Harness)));
  const editor = () => globalThis.__planEditor;
  await act(async () => {
    editor().act.updateArea('area-a', { name: 'One' });
    editor().act.updateArea('area-b', { name: 'Two' });
  });
  assert.deepEqual(
    offered.at(-1).areas.map((area) => area.name),
    ['One', 'Two'],
  );
  assert.deepEqual(offered.at(-1), editor().plan.areaPlan);
  assert.equal(editor().plan.dirty, false);
  await act(async () => editor().act.selectArea('area-a'));
  await act(async () => {
    editor().act.selectArea('area-b');
    editor().act.removeSelected();
  });
  assert.deepEqual(
    offered.at(-1).areas.map((area) => area.id),
    ['area-a'],
  );
  assert.deepEqual(offered.at(-1), editor().plan.areaPlan);
});

test('Discard keeps the bed as saved when leaving then fails', async () => {
  await openBed();
  globalThis.__fixture.failing('saveGarden', Error('Offline fixture'));
  await click('Add area');
  await selectArea();
  await type('planting-plant-spacing', '');
  await click('Back to garden');
  await click('Discard and return');
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'), 'the failed save keeps the editor');
  assert.equal(document.getElementById('planting-plant-spacing'), null, 'the unfinished field is discarded');
  await click('Back to garden');
  assert.equal(document.querySelector('section[aria-label="Unapplied area changes"]'), null);
});

test('while the editor leaves, the bed waits: Add area and Back are held', async () => {
  await openBed();
  globalThis.__fixture.save = () => new Promise(() => {});
  await click('Add area');
  await click('Back to garden');
  assert.equal(button('Add area').disabled, true);
  assert.equal(button('Back to garden').disabled, true);
});

test('a test may open a bed twice: the first page is left, and the second bed is the one on screen', async () => {
  await openBed();
  await openBed({ ...bed, name: 'Second bed' });
  assert.match(document.body.textContent, /Second bed/);
});
