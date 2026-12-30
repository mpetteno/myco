/*
 * What is left after something is removed or moved in the editor: the message with Undo that says
 * what went, and where the focus is, which a person at the keyboard goes on from.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { chips, straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { undoToast } from '../../support/ui/dom.mjs';
import {
  act,
  button,
  canvasProps,
  click,
  confirmDeleteAllAreas,
  emulatePhone,
  openBed,
  type,
} from '../../support/ui/layout-editor.mjs';

const said = () => undoToast()?.querySelector('[aria-live]').textContent;

const undoRemoval = () =>
  act(async () => [...undoToast().querySelectorAll('button')].find((item) => item.textContent === 'Undo').click());

const drawing = () => document.querySelector('[data-editor-drawing]');

const focusName = () =>
  document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.slice(0, 40);

const selectedArea = () => canvasProps().plan.areas.find((area) => area.id === canvasProps().selection.selectedId);

// The layers fold away; a person opens them to change one.
const openLayers = () =>
  act(async () => {
    document.getElementById('area-mulch-controls').open = true;
  });

// Presses a button as a person does, with the focus on it.
async function press(label) {
  await act(async () => button(label).focus());
  await click(label);
}

const layered = () =>
  rows({
    mulch: [
      { id: 'layer-a', material: straw },
      { id: 'layer-b', material: chips },
      { id: 'layer-c', material: straw },
    ],
  });

const threeCrops = () => {
  const area = patternArea('alternating');
  const [first, second] = area.pattern.components;
  return { ...area, pattern: { ...area.pattern, components: [first, second, { ...first, id: 'component-c' }] } };
};

test('a removed area says so with Undo, which selects it again and leaves the focus on the drawing', async () => {
  const [first, second] = [rows({ lengthCm: 60 }), rows({ id: 'area-b', yCm: 100, lengthCm: 60 })];
  await openBed({ ...bed, areaPlan: areaPlan(first, second) });
  const before = structuredClone(canvasProps().plan);
  await press('Remove selected area');
  assert.equal(canvasProps().plan.areas.length, 1);
  assert.equal(document.querySelector('dialog'), null, 'nothing is asked first');
  assert.equal(said(), 'Area removed');
  assert.equal(document.activeElement, drawing());

  await undoRemoval();
  assert.deepEqual(canvasProps().plan, before);
  assert.equal(canvasProps().selection.selectedId, first.id);
  assert.equal(document.activeElement, drawing());
  assert.equal(undoToast(), null);
});

const lettuces = () =>
  rows({ lengthCm: 60, occupiedPlantPositions: ['0:0:0'], succession: { turns: 2, intervalDays: 30 } });

// A bed whose first area stands planted in the recorded garden, with Plant this area again pressed
// on it. Answers the plan as it was before.
async function plantAgain() {
  const planted = { ...bed, areaPlan: areaPlan(lettuces(), rows({ id: 'area-b', yCm: 100, lengthCm: 60 })) };
  await openBed(planted, { recordedBeds: [planted] });
  const before = structuredClone(canvasProps().plan);
  await press('Plant this area again');
  return before;
}

test('a planted area is planted again in its place, with its turns, as a new area that is still to plant', async () => {
  const before = await plantAgain();
  const [again, other] = canvasProps().plan.areas;
  const { occupiedPlantPositions: _standing, ...free } = before.areas[0];
  assert.notEqual(again.id, free.id);
  assert.deepEqual({ ...again, id: free.id }, free);
  assert.deepEqual(other, before.areas[1]);
  assert.equal(canvasProps().selection.selectedId, again.id);
  assert.equal(button('Plant this area again'), undefined, 'it is still to plant');
  assert.equal(said(), 'Area to plant again');
  assert.equal(document.activeElement, drawing());
});

test('Undo of an area planted again brings back the one recorded, to plant again', async () => {
  const before = await plantAgain();
  await undoRemoval();
  assert.deepEqual(canvasProps().plan, before);
  assert.ok(button('Plant this area again'));
});

test('an area the recorded garden has not planted has no button to plant it again', async () => {
  const [added, bare] = [rows({ lengthCm: 60 }), rows({ id: 'area-b', yCm: 100, lengthCm: 60 })];
  const { kind: _kind, rowDirection: _d, rowCount: _c, rowSpacingCm: _s, pattern: _p, ...ground } = bare;
  await openBed(
    { ...bed, areaPlan: areaPlan(added, bare) },
    { recordedBeds: [{ ...bed, areaPlan: areaPlan({ ...ground, kind: 'unplanted', prepared: true }) }] },
  );
  for (const area of [added, bare]) {
    await act(async () => canvasProps().selection.onSelect(area.id));
    assert.equal(button('Plant this area again'), undefined, area.id);
  }
});

test('an area removed with the Delete key says so too, and the next change takes the message away', async () => {
  const second = rows({ id: 'area-b', yCm: 100, lengthCm: 60 });
  await openBed({ ...bed, areaPlan: areaPlan(rows({ lengthCm: 60 }), second) });
  await act(async () => drawing().focus());
  await act(async () =>
    drawing().dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  assert.equal(said(), 'Area removed');
  assert.equal(document.activeElement, drawing());
  await click('Add area');
  assert.equal(undoToast(), null);
});

test('on a phone, an area removed from its page says so over the bed, with the focus on the drawing', async () => {
  const restore = emulatePhone();
  try {
    await openBed({ ...bed, areaPlan: areaPlan(rows()) });
    await click('Edit area');
    await press('Remove selected area');
    assert.equal(document.querySelector('dialog[open]'), null);
    assert.equal(said(), 'Area removed');
    assert.equal(document.activeElement, drawing());
  } finally {
    restore();
  }
});

test('a removed mulch layer says so, and Undo brings it back with the focus on its button', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(layered()) });
  await openLayers();
  await press('Remove layer 2');
  assert.deepEqual(
    selectedArea().mulch.map((layer) => layer.id),
    ['layer-a', 'layer-c'],
  );
  assert.equal(said(), 'Mulch layer removed');
  await press('Remove layer 2');
  await undoRemoval();
  assert.equal(selectedArea().mulch.length, 2);
  assert.equal(focusName(), 'Remove layer 2');
});

test('after a mulch layer is removed the focus is on the layer that took its place, on the one before when it was the last, on Add mulch layer when none is left', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(layered()) });
  await openLayers();
  await press('Remove layer 2');
  assert.equal(focusName(), 'Remove layer 2');
  await press('Remove layer 2');
  assert.equal(focusName(), 'Remove layer 1', 'the one before when the last is removed');
  await press('Remove layer 1');
  assert.equal(document.activeElement, button('Add mulch layer'), 'the way to add one when none is left');
});

test('a removed crop of a mixture says so with Undo, and the focus stays among the crops', async () => {
  await openBed({ ...bed, areaPlan: patternPlan(threeCrops()) });
  await press('Remove crop A');
  assert.equal(selectedArea().pattern.components.length, 2);
  assert.equal(said(), 'Crop removed');
  // Two crops are always left, so theirs cannot be removed: the first button of the next crop has the focus.
  assert.equal(focusName(), 'Move crop A later');
  await undoRemoval();
  assert.equal(selectedArea().pattern.components.length, 3);
  assert.equal(focusName(), 'Remove crop A');
});

test('Undo of a removal from another panel goes to the area on the drawing', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(layered()) });
  await openLayers();
  await press('Remove layer 1');
  await click('Advice');
  await undoRemoval();
  assert.equal(selectedArea().mulch.length, 3);
  assert.equal(document.activeElement, drawing());
});

test('a mulch layer moved keeps the focus on the button pressed, or on the other once it can go no further', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(layered()) });
  await openLayers();
  await press('Higher: layer 1');
  assert.deepEqual(
    selectedArea().mulch.map((layer) => layer.id),
    ['layer-b', 'layer-a', 'layer-c'],
  );
  assert.equal(focusName(), 'Higher: layer 2');
  await press('Higher: layer 2');
  assert.equal(focusName(), 'Lower: layer 3');
});

test('a crop moved keeps the focus on the button pressed, or on the other once it can go no further', async () => {
  await openBed({ ...bed, areaPlan: patternPlan(threeCrops()) });
  await press('Move crop A later');
  assert.equal(focusName(), 'Move crop B later');
  await press('Move crop B later');
  assert.equal(focusName(), 'Move crop C earlier');
});

test('after Delete all areas and after Delete bed the focus is on the drawing', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { otherBeds: [{ ...bed, id: 'other-bed', xCm: 200 }] });
  await act(async () => canvasProps().selection.onSelect(null));
  await press('Delete all areas');
  await confirmDeleteAllAreas();
  assert.equal(canvasProps().plan.areas.length, 0);
  assert.equal(document.activeElement, drawing());

  await click('Settings');
  await press('Delete bed');
  assert.equal(canvasProps('garden').beds.length, 1);
  assert.equal(document.activeElement, drawing());
});

test('a removal is not undone by the message once the area it was in was changed', async () => {
  await openBed({ ...bed, areaPlan: patternPlan(threeCrops()) });
  await press('Remove crop C');
  await type('planting-row-count', '4');
  assert.equal(undoToast(), null);
});

test('Undo of a removed area leaves the open panel and what was typed in it as they are', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ lengthCm: 60 })) });
  await click('Settings');
  await type('bed-name', 'Herbs');
  await act(async () => drawing().focus());
  await act(async () =>
    drawing().dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  await undoRemoval();
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(document.getElementById('bed-name').value, 'Herbs');
  assert.equal(selectedArea().id, 'area-a');
});

test('Undo of a removal asks about another area’s changed form before it brings anything back', async () => {
  await openBed({
    ...bed,
    areaPlan: areaPlan(rows({ lengthCm: 60 }), rows({ id: 'area-b', yCm: 100, lengthCm: 60 })),
  });
  await press('Remove selected area');
  await act(async () => canvasProps().selection.onSelect('area-b', { openDetails: true }));
  await type('area-bounds-lengthCm', '40');
  await undoRemoval();
  assert.ok(document.querySelector('dialog[open]')?.textContent.includes('Unsaved changes'));
  assert.equal(canvasProps().plan.areas.length, 1);
  await click('Discard and leave');
  assert.equal(canvasProps().plan.areas.length, 2);
  assert.equal(selectedArea().id, 'area-a');
});

test('the message goes when the garden changed elsewhere, since nothing may be undone then', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) });
  globalThis.__fixture.gardenConflict = true;
  await press('Remove selected area');
  assert.ok(canvasProps().mode.readOnly);
  assert.equal(undoToast(), null);
});

test('the message of a removed bed goes when the garden changed elsewhere', async () => {
  await openBed();
  globalThis.__fixture.gardenConflict = true;
  await click('Settings');
  await press('Delete bed');
  assert.equal(canvasProps('garden').beds.length, 0);
  assert.equal(undoToast(), null);
});

test('on a phone, Delete all areas leaves the focus on the page of the summary, which stays open', async () => {
  const restore = emulatePhone();
  try {
    await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { selectArea: false });
    await click('Summary');
    await press('Delete all areas');
    await confirmDeleteAllAreas();
    assert.equal(canvasProps().plan.areas.length, 0);
    assert.ok(document.querySelector('dialog[open]')?.contains(document.activeElement));
  } finally {
    restore();
  }
});
