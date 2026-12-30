import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { pickCrop } from '../../support/ui/dom.mjs';
import {
  cameraMoves,
  canvasProps,
  AreaCanvasInfo,
  BedResizeHandles,
  act,
  button,
  choose,
  click,
  fieldNotes,
  confirmDeleteAllAreas,
  createElement,
  createRoot,
  openBed,
  root,
  selectArea,
  setRoot,
  type,
} from '../../support/ui/layout-editor.mjs';

test('each area has its own saved direction and row count, defaulting to the longer bed side', async () => {
  await openBed({ ...bed, widthCm: 300, lengthCm: 100 });
  await click('Add area');
  assert.equal(document.getElementById('planting-area-direction').value, 'width');
  assert.equal(document.getElementById('planting-row-count').value, '2');
  assert.ok(!document.body.textContent.includes('Minimum clearances:'));
  await click('Split selected area');
  await choose('planting-area-direction', 'length');
  await type('planting-row-count', '3');
  assert.equal(document.getElementById('planting-row-spacing'), null, 'row spacing is calculated in manual-count mode');

  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.version, 6);
  assert.equal(saved.areas[0].rowDirection, 'width');
  assert.equal(saved.areas[0].rowCount, 2);
  assert.equal(saved.areas[1].rowDirection, 'length');
  assert.equal(saved.areas[1].rowCount, 3);
  await type('planting-row-count', '');
  assert.ok(document.getElementById('planting-row-spacing'));
});

test('a row count can be entered even when the catalogue has no row-spacing recommendation', async () => {
  await openBed(bed, {
    prepare: (data) => {
      data.catalogue.families[0].rowSpacingCm = null;
    },
  });
  await click('Add area');
  await type('planting-row-count', '2');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.areas[0].rowCount, 2);
  assert.equal(saved.areas[0].pattern.crop.rowSpacingCm, null);
});

test('a crop with no row-spacing advice, picked for automatic rows, keeps the area valid at its own spacing', async () => {
  await openBed(bed, {
    prepare: (data) => {
      data.catalogue.families.push({
        id: 'family-b',
        name: 'Family B',
        notes: '',
        version: 1,
        plantSpacingCm: 30,
        rowSpacingCm: null,
      });
      data.catalogue.crops.push({ ...data.catalogue.crops[0], id: 'type-b', familyId: 'family-b', name: 'Type B' });
    },
  });
  await click('Add area');
  await type('planting-row-count', '');
  await type('planting-row-spacing', '35');
  const before = globalThis.__fixture.saves.length;
  await pickCrop('planting-crop', 'Type B');
  assert.ok(globalThis.__fixture.saves.length > before, 'the plan with the new crop is saved');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.pattern.crop.id, 'type-b');
  assert.equal(saved.rowCount, null);
  assert.equal(saved.rowSpacingCm, 35);
});

test('area resize commits balance borders, compress rows, reject cropping and keep warnings advisory', async () => {
  await openBed();
  await click('Add area');
  await type('planting-row-count', '3');
  const id = canvasProps().plan.areas[0].id;
  await act(async () => canvasProps().handlers.onBounds(id, { xCm: 0, yCm: 0, widthCm: 80, lengthCm: 200 }));
  assert.match(document.body.textContent, /Row gaps reach 25 cm/);
  assert.doesNotMatch(document.body.textContent, /All changes saved|Saving…/);
  await act(async () => canvasProps().handlers.onBounds(id, { xCm: 0, yCm: 0, widthCm: 35, lengthCm: 200 }));
  assert.equal(canvasProps().plan.areas[0].widthCm, 80);

  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].widthCm, 80);
});

test('an area moved past its neighbour takes the next number and stays selected, and Undo gives it back', async () => {
  const areaPlanOf = areaPlan(
    rows({ id: 'first', widthCm: 80, lengthCm: 90, rowCount: 1 }),
    rows({ id: 'second', xCm: 100, widthCm: 80, lengthCm: 90, rowCount: 1 }),
  );
  await openBed({ ...bed, widthCm: 300, lengthCm: 100, areaPlan: areaPlanOf });
  await selectArea('first');
  const numbers = () => canvasProps().plan.areas.map(({ id }) => id);
  assert.match(document.body.textContent, /Area 1 · Type A/);
  await act(async () => canvasProps().handlers.onBounds('first', { xCm: 200, yCm: 0, widthCm: 80, lengthCm: 90 }));
  assert.deepEqual(numbers(), ['second', 'first']);
  assert.match(document.body.textContent, /Area 2 · Type A/);
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan;
  assert.deepEqual(
    saved.areas.map(({ id }) => id),
    ['second', 'first'],
  );
  await click('Undo');
  assert.deepEqual(numbers(), ['first', 'second']);
  assert.match(document.body.textContent, /Area 1 · Type A/);
});

test('drag handles restore the last fitting geometry instead of letting rows lose their margins', async () => {
  const rectangle = { ...rows({ rowCount: 3 }), name: 'Area fixture' };
  const previews = [],
    commits = [];
  globalThis.__resizeHandles = [];
  setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(
      createElement(BedResizeHandles, {
        bed: rectangle,
        room: { beds: [rectangle], garden: bed },
        look: { pixelsPerCm: 1 },
        handlers: {
          onPreview: (value) => previews.push(value),
          onCommit: (value) => commits.push(value),
          canResize: (value) => value.widthCm >= 50,
        },
      }),
    ),
  );
  const handle = globalThis.__resizeHandles.find((item) => item.x === 100 && item.y === 100);
  assert.ok(handle);
  const node = {
    value: { x: 80, y: 100 },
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
  handle.onDragStart();
  handle.onDragMove({ target: node });
  assert.equal(previews.at(-1).widthCm, 80);
  node.position({ x: 45, y: 100 });
  handle.onDragMove({ target: node });
  assert.equal(previews.at(-1).widthCm, 80);
  assert.equal(node.x(), 80);
  handle.onDragEnd({ target: node });
  assert.equal(commits[0].widthCm, 80);
});

test('area name and live size sit in a fixed-height information bar with a text warning', async () => {
  setRoot(createRoot(document.getElementById('root')));
  const area = rows({ widthCm: 80, rowCount: 3 });
  await act(async () =>
    root.render(
      createElement(AreaCanvasInfo, {
        area,
        index: 0,
        measurements: [{ kind: 'row-gap', warning: true, distanceCm: 20, recommendedCm: 40 }],
      }),
    ),
  );
  assert.match(document.body.textContent, /80 × 200 cm/);
  assert.match(document.body.textContent, /Some gaps are below saved recommendations/);
});

test('inline area focus keeps the bed page, editable panels and autosave history shared', async () => {
  await openBed();
  await click('Add area');
  const id = canvasProps().selection.selectedId;
  await click('Focus area');
  const canvas = document.querySelector('[data-testid="bed-canvas"]');
  assert.ok(button('Back to garden'));
  assert.equal(button('Close calendar'), undefined);
  const focus = { action: 'focus', targetId: id };
  assert.deepEqual(cameraMoves(), [focus]);
  const writes = globalThis.__fixture.saves.length;
  await click('Zoom out');
  await click('Focus area');
  assert.deepEqual(cameraMoves(), [focus, { action: 'zoom-out' }, focus]);
  assert.equal(
    document.getElementById('bed-inspector').closest('[hidden]'),
    null,
    'focus keeps the inline controls open',
  );
  await selectArea();
  assert.equal(document.querySelector('[data-testid="bed-canvas"]'), canvas);
  assert.equal(globalThis.__fixture.saves.length, writes, 'view commands never save geometry');
  await type('planting-row-count', '3');
  assert.equal(document.getElementById('area-name'), null);
  await click('Add mulch layer');
  await click('Fit bed');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.rowCount, 3);
  assert.equal(saved.mulch.length, 1);
  assert.equal(document.querySelector('dialog'), null);
});

test('expanding a focused area autosaves the changed neighbour in the same garden revision', async () => {
  await openBed();
  await click('Add area');
  await click('Split selected area');
  const fixture = globalThis.__fixture;
  const [first, second] = canvasProps().plan.areas;
  await selectArea(first.id);
  await click('Focus area');
  const writes = fixture.saves.length,
    version = fixture.currentGarden.version;
  await act(async () => canvasProps().handlers.onBounds(first.id, { ...first, lengthCm: 120 }));
  assert.equal(fixture.saves.length, writes + 1);
  assert.equal(fixture.currentGarden.version, version + 1);
  const saved = fixture.saves.at(-1).beds[0].areaPlan.areas;
  assert.equal(saved[0].lengthCm, 120);
  assert.equal(saved[1].yCm, 120);
  assert.equal(saved[1].lengthCm, 80);
  assert.equal(saved[1].rowCount, second.rowCount);
  await act(async () => canvasProps().handlers.onBounds(first.id, { ...first, lengthCm: 175 }));
  assert.equal(fixture.saves.length, writes + 1, 'a neighbour with no room for plants rejects the whole resize');
  await click('Fit bed');
  await click('Back to garden');
  await click('Edit bed');
  assert.deepEqual(canvasProps().plan.areas, saved);
});

test('the fields of a new area hold the two row directions without their sizes, a removal button and no catalogue spacing button', async () => {
  await openBed();
  await click('Add area');
  assert.deepEqual(
    [...document.getElementById('planting-area-direction').options].map((item) => item.textContent),
    ['Along bed length', 'Along bed width'],
  );
  assert.ok(!document.body.textContent.includes('empty = automatic'));
  assert.equal(button('Use current catalogue spacing'), undefined);
  assert.ok(button('Remove selected area'));
});

test('the row count and the plant spacing of an area are reset each by its own button', async () => {
  await openBed();
  await click('Add area');
  await type('planting-row-count', '4');
  await type('planting-plant-spacing', '10');
  await click('Automatic');
  assert.equal(document.getElementById('planting-row-count').value, '');
  assert.equal(document.getElementById('planting-plant-spacing').value, '10');
  await click('Focus area');
  await click('Reset plant spacing');
  assert.equal(document.getElementById('planting-plant-spacing').value, '30');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].rowCount, null);
});

test('areas cannot be created without a catalogue crop or seed mixture', async () => {
  await openBed(bed, {
    prepare: (data) => {
      data.catalogue.crops = [];
      data.seedMixtures.length = 0;
    },
  });
  await click('Add area');
  assert.equal(canvasProps().plan.areas.length, 0);
  assert.equal(globalThis.__fixture.saves.length, 0);
  assert.match(document.body.textContent, /Add a crop or seed mixture/);
});

test('adjacent areas retain all their plants without a cross-area spacing control or override warning', async () => {
  const first = rows({
    widthCm: 50,
    rowCount: 1,
    rowSpacingCm: 100,
    crop: { ...snapshot, rowSpacingCm: 100, borderDistanceCm: 15 },
  });
  const second = { ...structuredClone(first), id: 'second', xCm: 50 };
  await openBed({ ...bed, areaPlan: areaPlan(first, second) });
  await selectArea();
  assert.equal(document.querySelector('section[aria-label="Area settings"] input[type="checkbox"]'), null);
  assert.ok(!document.body.textContent.includes('Keep spacing between areas'));
  await click('Summary');
  assert.match(document.querySelector('section[aria-label="Plants by crop"]').textContent, /in 2 areas.*12 plants/);
  assert.ok(!document.body.textContent.includes('Spacing checks between different areas are overridden'));
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('area settings contain fields and validation without explanatory paragraphs', async () => {
  await openBed();
  await click('Add area');
  await click('Focus area');
  const controls = () => document.querySelector('aside[aria-label="Areas"]');
  assert.ok(document.getElementById('area-purpose'));
  assert.ok(document.getElementById('planting-crop'));
  assert.ok(document.getElementById('planting-row-count'));
  // The distance the plants really have is a value, not an explanation.
  assert.deepEqual(
    [...controls().querySelectorAll('p')]
      .filter((p) => p.textContent && !p.closest('details'))
      .map((p) => p.textContent),
    ['Actual: 30 cm to 35 cm'],
  );
  for (const text of [
    'Measurements and resizing stay',
    'Saved reference:',
    'Minimum clearances:',
    'Grid spacing:',
    'Your chosen rows',
    'Custom spacing overrides',
  ])
    assert.ok(!document.body.textContent.includes(text));
  const writes = globalThis.__fixture.saves.length;
  await type('planting-plant-spacing', '');
  assert.equal(globalThis.__fixture.saves.length, writes);
  assert.deepEqual(fieldNotes('planting-plant-spacing'), ['Enter a distance above 0 cm.']);
  await type('planting-plant-spacing', '30');
  await choose('area-purpose', 'green_manure');
  await type('broadcast-density', '10.25');
  assert.ok(document.getElementById('seed-mixture'));
  assert.equal(document.getElementById('broadcast-total').readOnly, true);
  assert.equal(document.getElementById('broadcast-total').value, '21');
  assert.equal(document.getElementById('broadcast-component-0').readOnly, true);
  assert.equal(document.getElementById('broadcast-component-0').value, '21');
  assert.equal([...controls().querySelectorAll('p')].filter((p) => p.textContent && !p.closest('details')).length, 0);
  for (const text of [
    'Mixture proportions are by weight',
    'Green manure is grown for the soil',
    'No mulch on this area',
  ])
    assert.ok(!controls().textContent.includes(text));
});

test('area deletion and confirmed clearing can restore complete planting and mulch snapshots', async () => {
  const area = rows({ mulch: [{ id: 'mulch-layer', material: straw }] });
  const otherBed = { ...bed, id: 'other-bed', xCm: 200, areaPlan: areaPlan(rows({ id: 'other-area' })) };
  await openBed({ ...bed, areaPlan: areaPlan(area) }, { otherBeds: [otherBed] });
  const original = structuredClone(canvasProps().plan);
  await click('Remove selected area');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
  await click('Undo');
  assert.deepEqual(canvasProps().plan, original);
  assert.deepEqual(globalThis.__fixture.saves.at(-1).beds[0].areaPlan, original);
  assert.equal(canvasProps().selection.selectedId, null);
  await selectArea();
  assert.equal(button('Delete all areas'), undefined);
  const sections = [...document.querySelectorAll('#bed-inspector details')];
  assert.ok(sections.every((section) => section.querySelector('summary').textContent !== 'Plan tools'));
  assert.equal(sections.find((section) => section.querySelector('summary').textContent === 'Area actions').open, true);
  await act(async () => canvasProps().selection.onSelect(null));
  assert.ok(document.querySelector('#bed-inspector').contains(button('Delete all areas')));
  const count = globalThis.__fixture.saves.length;
  await click('Delete all areas');
  assert.equal(globalThis.__fixture.saves.length, count, 'opening confirmation does not clear');
  await click('Keep areas');
  assert.deepEqual(canvasProps().plan, original);
  await click('Delete all areas');
  await confirmDeleteAllAreas();
  assert.equal(button('Delete all areas'), undefined);
  assert.equal(canvasProps().plan.areas.length, 0);
  assert.deepEqual(globalThis.__fixture.saves.at(-1).beds[1].areaPlan, otherBed.areaPlan);
  await click('Undo');
  assert.deepEqual(canvasProps().plan, original);
});

test('undoing a zoomed area keeps the bed page usable', async () => {
  await openBed();
  await click('Add area');
  await click('Focus area');
  assert.ok(button('Fit bed'));
  await click('Undo');
  assert.ok(button('Back to garden'));
  assert.equal(canvasProps().plan.areas.length, 0);
  assert.equal(button('Undo').disabled, true);
});

test('a bed position that reaches outside the garden is refused and not saved', async () => {
  await openBed();
  await click('Settings');
  await type('bed-position-xCm', '450');
  await click('Update position');
  assert.match(document.body.textContent, /extend outside the garden/);
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('a bed position off the grid is saved rounded, with a line that says to what', async () => {
  await openBed();
  await click('Settings');
  await type('bed-position-xCm', '101');
  await click('Update position');
  assert.match(document.body.textContent, /Saved\. Distance from the left rounded to 100 cm\./);
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].xCm, 100);
});

test('Undo on the garden puts back a bed moved from its settings', async () => {
  await openBed();
  await click('Settings');
  await type('bed-position-xCm', '101');
  await click('Update position');
  await click('Back to garden');
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
});

test('area bounds that reach outside the bed are refused and leave the area where it is', async () => {
  await openBed();
  await click('Add area');
  await type('area-bounds-xCm', '25');
  await click('Update area bounds');
  assert.match(document.body.textContent, /extend outside the bed/);
  assert.equal(canvasProps().plan.areas[0].xCm, 0);
});

test('area bounds that fit are saved, and Undo takes them back', async () => {
  await openBed();
  await click('Add area');
  await type('area-bounds-lengthCm', '150');
  await click('Update area bounds');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].lengthCm, 150);
  await click('Undo');
  assert.equal(canvasProps().plan.areas[0].lengthCm, 200);
});

test('explicit area resize survives adjustments and ends on Done, deselection, undo and redo', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ id: 'resize-area' })) });
  assert.equal(canvasProps().mode.resizing, false);
  await click('Resize area');
  assert.equal(canvasProps().mode.resizing, true);
  const area = canvasProps().plan.areas[0];
  await act(async () => canvasProps().handlers.onBounds(area.id, { ...area, widthCm: area.widthCm - 5 }));
  assert.equal(canvasProps().mode.resizing, true);
  assert.equal(canvasProps().plan.areas[0].widthCm, area.widthCm - 5);
  await click('Done resizing');
  assert.equal(canvasProps().mode.resizing, false);
  await click('Resize area');
  await act(async () => canvasProps().selection.onSelect(null));
  assert.equal(canvasProps().mode.resizing, false);
  await click('Undo');
  assert.equal(canvasProps().mode.resizing, false);
  assert.equal(button('Redo').disabled, false);
  await click('Redo');
  assert.equal(canvasProps().mode.resizing, false);
  await act(async () => canvasProps().selection.onSelect('resize-area'));
  await click('Pan view');
  assert.equal(canvasProps().camera.panning, true);
  await click('Resize area');
  assert.equal(canvasProps().camera.panning, false);
  assert.equal(canvasProps().mode.resizing, true);
  await click('Pan view');
  assert.equal(canvasProps().mode.resizing, false);
  await click('Pan view');
  await selectArea();
  assert.equal(canvasProps().camera.panning, false);
});

test('creating an area starts resizing; focused editor shares mode and visible redo', async () => {
  await openBed();
  await click('Add area');
  assert.equal(canvasProps().mode.resizing, true);
  const id = canvasProps().selection.selectedId;
  await act(async () => canvasProps().handlers.onOpenArea({ kind: 'planting', id }));
  assert.equal(canvasProps().mode.resizing, true);
  await click('Done resizing');
  assert.equal(canvasProps().mode.resizing, false);
  assert.ok(button('Redo'));
  assert.equal(button('Redo').disabled, true);
  await click('Undo');
  assert.ok(button('Back to garden'));
  await click('Redo');
  assert.equal(canvasProps().mode.resizing, false);
});

test('locked plants stay where they are while the area is resized, on the drawing and from its fields', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ lengthCm: 100 })) });
  await selectArea();
  const saved = () => globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  const box = () => document.getElementById('planting-lock-plants');
  const writes = globalThis.__fixture.saves.length;
  assert.equal(box().checked, false);
  await act(async () => box().click());
  assert.equal(box().checked, true);
  assert.equal(globalThis.__fixture.saves.length, writes, 'the lock itself changes no plan');
  assert.match(document.body.textContent, /leaves its plants where they are/);
  await act(async () => canvasProps().handlers.onBounds('area-a', { xCm: 0, yCm: 0, widthCm: 100, lengthCm: 150 }));
  assert.deepEqual(saved().clearancesCm, { bottom: 65 });
  await type('area-bounds-lengthCm', '80');
  await click('Update area bounds');
  assert.match(document.body.textContent, /The plants of an area are locked/);
  assert.equal(saved().lengthCm, 150);
  await act(async () => box().click());
  await act(async () => canvasProps().handlers.onBounds('area-a', { xCm: 0, yCm: 0, widthCm: 100, lengthCm: 200 }));
  assert.deepEqual(saved().clearancesCm, { bottom: 65 }, 'unlocked, the distances stay and the plants spread');
});
