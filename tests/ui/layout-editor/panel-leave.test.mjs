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

test('Close on the bed settings asks about what was typed, and saves it when told to', async () => {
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
});

test('the question about typed work is an alert dialog that a screen reader hears whole', async () => {
  await openBed();
  await click('Settings');
  await type('bed-name', 'Herbs');
  await click('Close Bed settings');
  const question = document.querySelector('dialog[open]');
  assert.equal(question.getAttribute('role'), 'alertdialog');
  assert.equal(
    document.getElementById(question.getAttribute('aria-describedby')).textContent,
    'Save your changes before leaving, or discard them.',
  );
});

test('another tool, or an area chosen on the drawing, asks before it takes the place of changed bed settings', async () => {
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
});

test('a place typed for an area is asked about before another area is chosen', async () => {
  await openBed({ ...bed, areaPlan: twoAreas() });
  await type('area-bounds-lengthCm', '40');
  await selectArea('area-b');
  assert.ok(asked());
  await click('Save and leave');
  assert.equal(canvasProps().plan.areas[0].lengthCm, 40);
  assert.equal(canvasProps().selection.selectedId, 'area-b');
  assert.equal(value('area-bounds-lengthCm'), '60');
});

test('a new bed being typed is asked about before another panel or a bed takes its place', async () => {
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
});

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
  'a side of a new bed is rounded on leaving its field, which says so',
  { todo: 'red: nothing is said' },
  async () => {
    await openBed();
    await click('Back to garden');
    await deselectBed();
    await click('Add bed');
    const leaveLength = () =>
      act(async () => {
        document.getElementById('bed-length').focus();
        document.getElementById('bed-length').blur();
        await new Promise((done) => setTimeout(done));
      });
    await type('bed-name', 'Salads');
    await type('bed-width', '100');
    await type('bed-length', '118');
    await leaveLength();
    assert.equal(value('bed-length'), '120');
    const panel = document.getElementById('garden-add-bed');
    assert.match(panel.textContent, /Length rounded to 120 cm\./);
    // Leaving the field by pressing Add bed adds the bed, and the emptied field stays empty.
    await type('bed-length', '118');
    await act(async () => {
      document.getElementById('bed-length').focus();
      window.dispatchEvent(new window.Event('pointerdown'));
      document.getElementById('bed-length').blur();
    });
    assert.equal(value('bed-length'), '118', 'nothing moves under the pointer');
    await act(async () => {
      window.dispatchEvent(new window.Event('pointerup'));
      panel.querySelector('button[type="submit"]').click();
      await new Promise((done) => setTimeout(done));
    });
    assert.equal(globalThis.__fixture.saves.at(-1).beds.find((item) => item.name === 'Salads').lengthCm, 120);
  },
);

test('a bed added from its panel is selected, with the focus on the drawing, since Add bed makes way for the bed’s own tools', async () => {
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
});

test('Add area, asked about a changed area first, finds its place in the plan as saved', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) });
  await type('area-bounds-lengthCm', '50');
  await click('Add area');
  await click('Save and leave');
  const [first, added] = canvasProps().plan.areas;
  assert.equal(first.lengthCm, 50);
  assert.equal(added?.yCm, 50, 'the room the save made');
});

test('Paste asks about a changed area before the copy takes its place', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ lengthCm: 60 })) });
  await click('Copy area');
  await type('area-bounds-lengthCm', '100');
  await click('Paste area');
  assert.ok(asked());
  assert.equal(canvasProps().plan.areas.length, 1);
  await click('Save and leave');
  assert.deepEqual(
    canvasProps().plan.areas.map((area) => [area.yCm, area.lengthCm]),
    [
      [0, 100],
      [100, 60],
    ],
  );
});

test('Undo keeps a measure that is still being typed', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ lengthCm: 60 })) });
  await type('area-bounds-lengthCm', '40');
  await act(async () => document.getElementById('area-bounds-lengthCm').form.requestSubmit());
  await type('area-bounds-widthCm', '35');
  await click('Undo');
  assert.equal(asked(), false);
  assert.equal(canvasProps().plan.areas[0].lengthCm, 60);
  assert.equal(value('area-bounds-lengthCm'), '60');
  assert.equal(value('area-bounds-widthCm'), '35');
});

test('Undo of a resize keeps the bed’s name that is being typed', async () => {
  await openBed({ ...bed, areaPlan: twoAreas() });
  await click('Settings');
  await type('bed-length', String(bed.lengthCm + 20));
  await act(async () => document.getElementById('bed-length').form.requestSubmit());
  await type('bed-name', 'Herbs');
  await click('Undo');
  assert.equal(asked(), false);
  assert.equal(value('bed-length'), String(bed.lengthCm));
  assert.equal(value('bed-name'), 'Herbs');
});

test('Undo that takes a new area away asks about what was typed in it, and what is saved is not undone', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ lengthCm: 60 })) });
  await click('Add area');
  await type('area-bounds-widthCm', '35');
  await click('Undo');
  assert.ok(asked());
  assert.equal(canvasProps().plan.areas.length, 2);
  await click('Save and leave');
  assert.deepEqual(
    canvasProps().plan.areas.map((area) => area.widthCm),
    [bed.widthCm, 35],
  );
  await click('Undo');
  await click('Undo');
  assert.equal(canvasProps().plan.areas.length, 1);
});

test('the panel’s own button, asked about its form first, leaves the panel closed after Save', async () => {
  await openBed();
  await click('Back to garden');
  await deselectBed();
  await click('Add bed');
  await type('bed-name', 'Salads');
  await type('bed-width', '50');
  await type('bed-length', '50');
  await act(async () => document.getElementById('garden-add-bed-button').click());
  assert.ok(asked());
  await click('Save and leave');
  assert.equal(document.getElementById('garden-add-bed'), null);
  const added = canvasProps('garden').beds.at(-1);
  assert.equal(added.name, 'Salads');
  assert.equal(canvasProps('garden').selection.selectedId, added.id);
});

test('Close on a new bed, saved from the question, leaves the focus on the drawing', async () => {
  await openBed();
  await click('Back to garden');
  await deselectBed();
  await click('Add bed');
  await type('bed-name', 'Salads');
  await type('bed-width', '50');
  await type('bed-length', '50');
  for (const label of ['Close Add bed', 'Save and leave']) {
    await act(async () => button(label).focus());
    await click(label);
  }
  assert.equal(document.getElementById('garden-add-bed'), null);
  assert.equal(document.activeElement, document.querySelector('[data-editor-drawing]'));
});
