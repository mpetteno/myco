/*
 * Leaving a side panel of the editor with something typed in it: its Close, and whatever else
 * would drop the form, asks to save, discard or stay, as a phone's page does.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  act,
  button,
  canvasProps,
  click,
  deselectBed,
  openBed,
  selectArea,
  type,
} from '../../support/ui/layout-editor.mjs';

const asked = () => !!document.querySelector('dialog[open]')?.textContent.includes('Unsaved changes');
const value = (id) => document.getElementById(id)?.value;
const twoAreas = () => areaPlan(rows({ lengthCm: 60 }), rows({ id: 'area-b', yCm: 100, lengthCm: 60 }));

test(
  'Close on the bed settings asks about what was typed, and saves it when told to',
  { todo: 'red: agreed for 8e' },
  async () => {
    await openBed();
    await click('Settings');
    await type('bed-name', 'Herbs');
    await click('Close Bed settings');
    assert.ok(asked());
    await click('Stay');
    assert.equal(value('bed-name'), 'Herbs');
    await click('Close Bed settings');
    await click('Save and leave');
    assert.equal(globalThis.__fixture.saves.at(-1).beds[0].name, 'Herbs');
    assert.equal(document.activeElement, button('Settings'));
  },
);

test(
  'another tool, or an area chosen on the drawing, asks before it takes the place of changed bed settings',
  { todo: 'red: agreed for 8e' },
  async () => {
    await openBed({ ...bed, areaPlan: twoAreas() }, { selectArea: false });
    await click('Settings');
    await type('bed-name', 'Herbs');
    await click('Summary');
    assert.ok(asked());
    await click('Stay');
    await selectArea('area-b');
    assert.ok(asked());
    assert.equal(canvasProps().selection.selectedId, null, 'nothing is chosen until the answer');
    await click('Discard and leave');
    assert.equal(canvasProps().selection.selectedId, 'area-b');
    assert.ok(document.getElementById('planting-row-count'));
  },
);

test(
  'a place typed for an area is asked about before another area is chosen',
  { todo: 'red: agreed for 8e' },
  async () => {
    await openBed({ ...bed, areaPlan: twoAreas() });
    await type('area-bounds-lengthCm', '40');
    await selectArea('area-b');
    assert.ok(asked());
    await click('Save and leave');
    assert.equal(canvasProps().plan.areas[0].lengthCm, 40);
    assert.equal(canvasProps().selection.selectedId, 'area-b');
    assert.equal(value('area-bounds-lengthCm'), '60');
  },
);

test(
  'a new bed being typed is asked about before another panel or a bed takes its place',
  { todo: 'red: agreed for 8e' },
  async () => {
    await openBed();
    await click('Back to garden');
    await deselectBed();
    await click('Add bed');
    await type('bed-name', 'Salads');
    await click('Summary');
    assert.ok(asked());
    await click('Stay');
    await act(async () => canvasProps('garden').selection.onSelect(bed.id, { openDetails: true }));
    assert.ok(asked());
    await click('Discard and leave');
    assert.equal(canvasProps('garden').selection.selectedId, bed.id);
    assert.equal(document.getElementById('garden-add-bed'), null);
  },
);

test('a bed chosen on the drawing asks nothing when nothing was typed', async () => {
  await openBed();
  await click('Back to garden');
  await deselectBed();
  await click('Summary');
  await act(async () => canvasProps('garden').selection.onSelect(bed.id, { openDetails: true }));
  assert.equal(asked(), false);
  assert.equal(canvasProps('garden').selection.selectedId, bed.id);
});

test(
  'a bed added from its panel is selected, with the focus on the drawing, since Add bed makes way for the bed’s own tools',
  { todo: 'red: agreed for 8e' },
  async () => {
    await openBed();
    await click('Back to garden');
    await deselectBed();
    await click('Add bed');
    await type('bed-name', 'Salads');
    await type('bed-width', '100');
    await type('bed-length', '100');
    const submit = document.querySelector('#garden-add-bed button[type="submit"]');
    await act(async () => submit.focus());
    await act(async () => submit.click());
    assert.equal(document.getElementById('garden-add-bed'), null);
    assert.equal(button('Add bed'), undefined);
    assert.equal(document.activeElement, document.querySelector('[data-editor-drawing]'));
  },
);
