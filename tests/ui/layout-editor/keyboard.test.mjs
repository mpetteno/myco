import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { assertNoHistoryWrite, historySnapshot } from '../../support/editor.mjs';
import { rows, broadcast, areaPlan } from '../../support/fixtures/areas.mjs';
import { straw, chips } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  cameraMoves,
  canvasProps,
  GardenPage,
  act,
  button,
  click,
  createElement,
  createRoot,
  root,
  setRoot,
  layoutEditorFixture,
  WorkspaceNavigationProvider,
} from '../../support/ui/layout-editor.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

afterEach(() => window.getSelection().removeAllRanges());

const openSelectedArea = () => act(async () => canvasProps().selection.onSelect(canvasProps().plan.areas[0].id));

const selectedArea = () => canvasProps().plan.areas.find((area) => area.id === canvasProps().selection.selectedId);

async function key(value, modifiers = { ctrlKey: true }, target = window) {
  const event = new window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true, ...modifiers });
  await act(async () => target.dispatchEvent(event));
  return event;
}

async function open(beds = [bed], options = {}) {
  const document = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds };
  globalThis.__fixture = layoutEditorFixture({
    saves: [],
    save: async () => {},
    records: [],
    historyDocument: document,
    seedMixtures: [],
    mulchCatalogue: { types: [straw, chips] },
    catalogue: {
      families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
      crops: [
        {
          id: 'type-a',
          familyId: 'family-a',
          name: 'Type A',
          notes: '',
          version: 1,
          plantSpacingCm: null,
          rowSpacingCm: null,
        },
      ],
      rules: [],
    },
    ...options,
  });
  setRoot(createRoot(globalThis.document.getElementById('root')));
  await act(async () =>
    root.render(
      inWorkspace(
        { WorkspaceNavigationProvider },
        createElement(GardenPage, {
          garden: { ...document, id: 'garden-a', ownerId: 'owner-a', version: 1, updatedAt: '2026-01-01' },
          screenCallbacks: {
            onSaved() {},
            onReload: async () => {},
            onDiscardChanges() {},
          },
        }),
      ),
    ),
  );
  await click('Select fixture bed');
}

const source = () =>
  rows({
    lengthCm: 80,
    mulch: [
      { id: 'layer-a', material: straw },
      { id: 'layer-b', material: chips },
    ],
  });

test('garden copy/paste, undo and both redo shortcuts restore complete beds through autosave', async () => {
  const original = { ...bed, areaPlan: areaPlan(source()) };
  await open([original]);
  const history = historySnapshot();
  await key('c', { metaKey: true });
  await key('v', { metaKey: true });
  assert.equal(canvasProps('garden').beds.length, 2);
  const copied = structuredClone(canvasProps('garden').beds[1]);
  assert.notEqual(copied.areaPlan.areas[0].id, original.areaPlan.areas[0].id);
  await key('z', { metaKey: true });
  assert.equal(canvasProps('garden').beds.length, 1);
  await key('Z', { metaKey: true, shiftKey: true });
  assert.deepEqual(canvasProps('garden').beds[1], copied);
  await key('z');
  await key('y');
  assert.deepEqual(canvasProps('garden').beds[1], copied);
  assert.deepEqual(globalThis.__fixture.saves.at(-1).beds[1], copied);
  assertNoHistoryWrite(history);
});

test('a no-op move preserves redo while a new real edit discards it', async () => {
  await open();
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 50, yCm: 0 }));
  await key('z');
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 0, yCm: 0 }));
  await key('y');
  assert.equal(canvasProps('garden').beds[0].xCm, 50);
  await key('z');
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 100, yCm: 0 }));
  const event = await key('y');
  assert.equal(event.defaultPrevented, false);
  assert.equal(canvasProps('garden').beds[0].xCm, 100);
});

test('areas copy their planting snapshots and ordered mulch independently, and undo/redo autosave the exact pasted IDs', async () => {
  await open([{ ...bed, areaPlan: areaPlan(source()) }]);
  await click('Edit bed');
  await openSelectedArea();
  await key('c');
  await act(async () => canvasProps().handlers.onBounds('area-a', { xCm: 0, yCm: 0, widthCm: 100, lengthCm: 90 }));
  await key('v');
  const pasted = structuredClone(selectedArea());
  assert.equal(pasted.yCm, 90);
  assert.equal(pasted.lengthCm, 80, 'copy retains the original geometry');
  assert.equal(pasted.yCm % 5, 0);
  assert.equal(pasted.xCm % 5, 0);
  assert.deepEqual(pasted.pattern.crop, source().pattern.crop);
  assert.notEqual(pasted.id, 'area-a');
  assert.deepEqual(
    pasted.mulch.map((layer) => layer.material),
    [straw, chips],
  );
  assert.ok(pasted.mulch.every((layer, index) => layer.id !== source().mulch[index].id));
  await key('z');
  assert.equal(canvasProps().plan.areas.length, 1);
  await key('z', { ctrlKey: true, shiftKey: true });
  assert.deepEqual(canvasProps().plan.areas[1], pasted);
  assert.deepEqual(globalThis.__fixture.saves.at(-1).beds[0].areaPlan, canvasProps().plan);
  assert.equal(globalThis.__fixture.records.length, 0);
});

test('focused areas support copy/paste and the same undo/redo history as the bed editor', async () => {
  await open([{ ...bed, areaPlan: areaPlan(source()) }]);
  await click('Edit bed');
  await openSelectedArea();
  await act(async () => canvasProps().handlers.onOpenArea({ kind: 'planting', id: 'area-a' }));
  const focused = [{ action: 'focus', targetId: 'area-a' }];
  assert.deepEqual(cameraMoves(), focused);
  await key('c');
  await key('v');
  const id = selectedArea().id;
  assert.equal(canvasProps().selection.selectedId, id);
  assert.deepEqual(cameraMoves(), focused, 'paste leaves the camera alone, on the same drawing');
  await key('z');
  assert.equal(canvasProps().plan.areas.length, 1);
  assert.ok(button('Back to garden'), 'removing the focused copy returns to the bed');
  await key('y');
  assert.equal(canvasProps().plan.areas.length, 2);
  await act(async () => canvasProps().handlers.onOpenArea({ kind: 'planting', id }));
  await click('Fit bed');
  await key('z');
  assert.equal(canvasProps().plan.areas.length, 1);
});

test('Backspace and Delete remove only the selected area and keep deletion undoable', async () => {
  const first = source(),
    second = rows({ id: 'area-b', yCm: 80, lengthCm: 80 });
  await open([{ ...bed, areaPlan: areaPlan(first, second) }]);
  await click('Edit bed');
  await openSelectedArea();
  const search = document.getElementById('planting-search');
  assert.ok(search);
  assert.equal((await key('Backspace', {}, search)).defaultPrevented, false);
  for (const modifiers of [{ repeat: true }, { isComposing: true }, { shiftKey: true }, { ctrlKey: true }]) {
    assert.equal((await key('Backspace', modifiers)).defaultPrevented, false);
  }
  const dialog = document.createElement('dialog');
  document.body.append(dialog);
  dialog.showModal();
  try {
    assert.equal((await key('Backspace', {})).defaultPrevented, false);
  } finally {
    dialog.close();
    dialog.remove();
  }
  assert.equal(globalThis.__fixture.saves.length, 0);
  assert.equal((await key('Backspace', {})).defaultPrevented, true);
  assert.deepEqual(
    canvasProps().plan.areas.map((area) => area.id),
    [second.id],
  );
  assert.equal((await key('Backspace', {})).defaultPrevented, false);
  await key('z');
  await openSelectedArea();
  await click('Focus area');
  assert.equal((await key('Delete', {})).defaultPrevented, true);
  assert.deepEqual(
    globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas.map((area) => area.id),
    [second.id],
  );
  await key('z');
  assert.deepEqual(canvasProps().plan.areas[0].mulch, first.mulch);
});

test('an area can be copied to another bed without sharing nested mixture data or mulch IDs', async () => {
  const area = broadcast({ lengthCm: 80, mulch: source().mulch });
  const other = { ...bed, id: 'bed-b', name: 'Bed B', xCm: 200 };
  await open([{ ...bed, areaPlan: areaPlan(area) }, other]);
  await click('Edit bed');
  await openSelectedArea();
  await key('c');
  await click('Back to garden');
  await act(async () => canvasProps('garden').handlers.onEditBed(other.id));
  await key('v');
  const pasted = selectedArea();
  assert.equal(pasted.kind, 'broadcast');
  assert.deepEqual(pasted.sowing, area.sowing);
  assert.notEqual(pasted.sowing, area.sowing);
  assert.notEqual(pasted.id, area.id);
  assert.deepEqual(
    pasted.mulch.map((layer) => layer.material),
    area.mulch.map((layer) => layer.material),
  );
  assert.notEqual(pasted.mulch[0].id, area.mulch[0].id);
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas.length, 1);
});

test('pasting into a full bed fails without shrinking neighbours, creating undo entries or saving', async () => {
  await open([{ ...bed, areaPlan: areaPlan(rows()) }]);
  await click('Edit bed');
  await openSelectedArea();
  const before = structuredClone(canvasProps().plan);
  await key('c');
  await key('v');
  assert.deepEqual(canvasProps().plan, before);
  assert.equal(globalThis.__fixture.saves.length, 0);
  assert.match(document.body.textContent, /cannot be pasted here/);
  assert.equal((await key('z')).defaultPrevented, false);
});

test('text inputs, select controls, editable elements, composition and modified browser shortcuts retain their native behavior', async () => {
  await open([{ ...bed, areaPlan: areaPlan(source()) }]);
  await click('Edit bed');
  await openSelectedArea();
  await key('c');
  const before = structuredClone(canvasProps().plan);
  for (const target of [document.getElementById('planting-row-count'), document.getElementById('area-purpose')]) {
    assert.ok(target);
    for (const shortcut of ['c', 'v', 'z', 'y'])
      assert.equal((await key(shortcut, { ctrlKey: true }, target)).defaultPrevented, false);
  }
  const editable = document.createElement('div');
  editable.setAttribute('contenteditable', 'true');
  document.body.append(editable);
  assert.equal((await key('v', { metaKey: true }, editable)).defaultPrevented, false);
  editable.remove();
  for (const modifiers of [
    { ctrlKey: true, isComposing: true },
    { ctrlKey: true, repeat: true },
    { ctrlKey: true, altKey: true },
    { ctrlKey: true, shiftKey: true },
  ]) {
    assert.equal((await key('v', modifiers)).defaultPrevented, false);
  }
  assert.deepEqual(canvasProps().plan, before);
});

test(
  'Backspace after the wheel turned over a number field edits the field, not the drawing',
  { todo: 'red: the area is removed' },
  async () => {
    await open([{ ...bed, areaPlan: areaPlan(source()) }]);
    await click('Edit bed');
    await openSelectedArea();
    const field = document.querySelector('input[type="number"]:enabled');
    assert.ok(field);
    field.focus();
    await act(async () => {
      field.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, deltaY: 40 }));
      await new Promise((resolve) => setTimeout(resolve));
    });
    await key('Backspace', {}, document.activeElement);
    assert.equal(canvasProps().plan.areas.length, 1);
    assert.equal(document.activeElement, field);
  },
);

test('modal confirmations block shortcuts in editors behind them', async () => {
  await open([{ ...bed, areaPlan: areaPlan(source()) }]);
  await click('Edit bed');
  await openSelectedArea();
  await key('c');
  await act(async () => canvasProps().selection.onSelect(null));
  await click('Delete all areas');
  assert.ok(document.querySelector('dialog[open]'));
  for (const shortcut of ['c', 'v', 'z', 'y', 'Delete', 'Backspace'])
    assert.equal((await key(shortcut, shortcut.length === 1 ? { ctrlKey: true } : {})).defaultPrevented, false);
  await click('Keep areas');
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('undo and redo coalesce safely behind a pending garden autosave', async () => {
  await open();
  let release;
  globalThis.__fixture.save = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 50, yCm: 0 }));
  await key('z');
  await key('y');
  await key('z');
  globalThis.__fixture.save = async () => {};
  await act(async () => release());
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].xCm, 0);
  await key('y');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].xCm, 50);
});

test('the area limit blocks paste even when there is geometrically free space', async () => {
  const areas = Array.from({ length: 12 }, (_, index) =>
    broadcast({ id: `area-${index}`, xCm: index * 5, widthCm: 5, lengthCm: 100 }),
  );
  await open([{ ...bed, areaPlan: areaPlan(...areas) }]);
  await click('Edit bed');
  await openSelectedArea();
  await key('c');
  await key('v');
  assert.equal(canvasProps().plan.areas.length, 12);
  assert.equal(globalThis.__fixture.saves.length, 0);
  assert.match(document.body.textContent, /cannot be pasted here/);
});

test('mixed areas copy component and mulch snapshots independently and Undo/Redo preserve pasted IDs', async () => {
  const area = patternArea('alternating', { lengthCm: 80, mulch: source().mulch });
  await open([{ ...bed, areaPlan: patternPlan(area) }]);
  await click('Edit bed');
  await openSelectedArea();
  await key('c');
  await key('v');
  const pasted = structuredClone(selectedArea());
  assert.equal(canvasProps().plan.version, 6);
  assert.equal(pasted.yCm, 80);
  assert.notEqual(pasted.id, area.id);
  assert.notEqual(pasted.mulch[0].id, area.mulch[0].id);
  assert.ok(pasted.pattern.components.every((entry, index) => entry.id !== area.pattern.components[index].id));
  assert.deepEqual(
    pasted.pattern.components.map((entry) => entry.crop),
    area.pattern.components.map((entry) => entry.crop),
  );
  await key('z');
  assert.equal(canvasProps().plan.areas.length, 1);
  await key('y');
  assert.deepEqual(
    canvasProps().plan.areas.find((area) => area.id === pasted.id),
    pasted,
  );
  assert.deepEqual(globalThis.__fixture.saves.at(-1).beds[0].areaPlan, canvasProps().plan);
});

test('pasting mixed rows into another bed keeps its single-crop row, and Undo and Redo keep the plan format', async () => {
  const area = patternArea('alternating', { lengthCm: 80 }),
    other = {
      ...bed,
      id: 'bed-b',
      name: 'Other bed',
      xCm: 200,
      areaPlan: areaPlan(rows({ id: 'existing', lengthCm: 80 })),
    };
  await open([{ ...bed, areaPlan: patternPlan(area) }, other]);
  await click('Edit bed');
  await openSelectedArea();
  await key('c');
  await click('Back to garden');
  await act(async () => canvasProps('garden').handlers.onEditBed(other.id));
  await key('v');
  const copied = structuredClone(selectedArea()),
    plan = canvasProps().plan;
  assert.equal(plan.version, 6);
  assert.equal(plan.areas[0].pattern.kind, 'single');
  assert.equal(plan.areas[1].pattern.kind, 'alternating');
  assert.equal(copied.yCm, 80);
  assert.notEqual(copied.pattern.components[0].id, area.pattern.components[0].id);
  await key('z');
  assert.equal(canvasProps().plan.version, 6);
  assert.equal(canvasProps().plan.areas.length, 1);
  await key('y');
  assert.deepEqual(
    canvasProps().plan.areas.find((area) => area.id === copied.id),
    copied,
  );
  assert.equal(globalThis.__fixture.saves.at(-1).beds[1].areaPlan.version, 6);
});

test('mixed split restarts the pattern with fresh IDs and rejects a further split that cannot fit', async () => {
  const area = patternArea('in-row', { lengthCm: 100 });
  await open([{ ...bed, widthCm: 200, areaPlan: patternPlan(area) }]);
  await click('Edit bed');
  await openSelectedArea();
  await click('Split selected area');
  const plan = structuredClone(canvasProps().plan),
    second = plan.areas[1];
  assert.equal(plan.areas.length, 2);
  assert.equal(second.widthCm, 50);
  assert.ok(second.pattern.components.every((entry, index) => entry.id !== area.pattern.components[index].id));
  const before = globalThis.__fixture.saves.length;
  await click('Split selected area');
  assert.equal(globalThis.__fixture.saves.length, before);
  assert.deepEqual(canvasProps().plan, plan);
  await key('z');
  assert.deepEqual(canvasProps().plan, patternPlan(area));
  await key('y');
  assert.deepEqual(canvasProps().plan, plan);
});

test('Delete with focus on Copy area keeps the selected area', async () => {
  await open([{ ...bed, areaPlan: areaPlan(source()) }]);
  await click('Edit bed');
  await openSelectedArea();
  const copy = button('Copy area');
  copy.focus();
  assert.equal((await key('Delete', {}, copy)).defaultPrevented, false);
  assert.equal(canvasProps().plan.areas.length, 1);
  document.querySelector('[data-testid="bed-canvas"]').focus();
  assert.equal((await key('Delete', {})).defaultPrevented, true);
  assert.equal(canvasProps().plan.areas.length, 0);
});

test('Cmd+Y is left to the browser; Ctrl+Y redoes', async () => {
  await open();
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 50, yCm: 0 }));
  await key('z');
  assert.equal((await key('y', { metaKey: true })).defaultPrevented, false);
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  assert.equal((await key('y', { ctrlKey: true })).defaultPrevented, true);
  assert.equal(canvasProps('garden').beds[0].xCm, 50);
});
