/*
 * The edits of a garden document as one pure function: each change is checked against the
 * document it is made on, and comes back as the new document, with the id of what it added, or
 * as the reason it is refused. A drag that may not go anywhere gives the same document back.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { editGarden, english: t } = await loadModule('tests/unit/gardens/garden-edits-modules.ts', 'garden-edits');

after(cleanupModules);

const bed = (values = {}) => ({
  id: 'bed-a',
  name: 'Bed A',
  xCm: 100,
  yCm: 100,
  widthCm: 100,
  lengthCm: 200,
  ...values,
});

const garden = (values = {}) => ({
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 400 },
  beds: [bed()],
  ...values,
});

// The ids the edits hand out, in order.
function context() {
  let next = 0;
  return { t, newId: () => `new-${(next += 1)}` };
}

const edit = (document, change) => editGarden(document, change, context());

test('a size that leaves a bed outside is refused, and one that keeps every bed inside is taken', () => {
  assert.deepEqual(edit(garden(), { kind: 'dimensions', dimensions: { widthCm: 150, lengthCm: 400 } }), {
    error: { key: 'editor.outsideGarden' },
  });
  const { document } = edit(garden(), { kind: 'dimensions', dimensions: { widthCm: 300, lengthCm: 300 } });
  assert.deepEqual(document.dimensions, { widthCm: 300, lengthCm: 300 });
});

test('a new bed takes the next id and a free place, and a full garden refuses it', () => {
  const added = edit(garden(), { kind: 'bed-saved', details: { name: 'Bed B', widthCm: 100, lengthCm: 100 } });
  assert.equal(added.id, 'new-1');
  const made = added.document.beds.find((item) => item.id === 'new-1');
  assert.equal(made.name, 'Bed B');
  assert.ok(
    added.document.beds.every(
      (item) =>
        item === made ||
        item.xCm + item.widthCm <= made.xCm ||
        made.xCm + made.widthCm <= item.xCm ||
        item.yCm + item.lengthCm <= made.yCm ||
        made.yCm + made.lengthCm <= item.yCm,
    ),
  );
  const full = garden({ dimensions: { widthCm: 100, lengthCm: 200 }, beds: [bed({ xCm: 0, yCm: 0 })] });
  assert.deepEqual(edit(full, { kind: 'bed-saved', details: { name: 'Bed B', widthCm: 100, lengthCm: 100 } }), {
    error: { key: 'editor.noBedSpace' },
  });
});

test('a bed saved with a new size and name keeps its place, and one that would overlap a neighbour is refused', () => {
  const { document } = edit(garden(), {
    kind: 'bed-saved',
    bedId: 'bed-a',
    details: { name: 'Herbs', widthCm: 120, lengthCm: 200 },
  });
  assert.deepEqual(document.beds[0], bed({ name: 'Herbs', widthCm: 120 }));
  const two = garden({ beds: [bed(), bed({ id: 'bed-b', name: 'Bed B', xCm: 250 })] });
  assert.deepEqual(
    edit(two, { kind: 'bed-saved', bedId: 'bed-a', details: { name: 'Bed A', widthCm: 200, lengthCm: 200 } }),
    {
      error: { key: 'editor.bedOverlap' },
    },
  );
});

test('a bed dragged to a free place goes there, and one dragged onto another stays where it was', () => {
  const two = garden({ beds: [bed(), bed({ id: 'bed-b', name: 'Bed B', xCm: 300 })] });
  const free = edit(two, { kind: 'bed-moved', bedId: 'bed-a', proposed: { xCm: 0, yCm: 50 } }).document;
  assert.deepEqual([free.beds[0].xCm, free.beds[0].yCm], [0, 50]);
  const blocked = edit(two, { kind: 'bed-moved', bedId: 'bed-a', proposed: { xCm: 280, yCm: 100 } }).document;
  assert.deepEqual([blocked.beds[0].xCm, blocked.beds[0].yCm], [100, 100]);
});

test('a drag that may not go anywhere gives the same document back: onto a neighbour, or onto its own place', () => {
  const two = garden({ beds: [bed(), bed({ id: 'bed-b', name: 'Bed B', xCm: 300 })] });
  assert.equal(edit(two, { kind: 'bed-moved', bedId: 'bed-a', proposed: { xCm: 280, yCm: 100 } }).document, two);
  assert.equal(edit(two, { kind: 'bed-moved', bedId: 'bed-a', proposed: { xCm: 100, yCm: 100 } }).document, two);
});

test('a resize over a neighbour gives the same document back', () => {
  const two = garden({ beds: [bed(), bed({ id: 'bed-b', name: 'Bed B', xCm: 300 })] });
  const resized = edit(two, {
    kind: 'bed-resized',
    bedId: 'bed-a',
    bounds: { xCm: 100, yCm: 100, widthCm: 300, lengthCm: 200 },
  });
  assert.equal(resized.document, two);
});

test('a bed placed exactly on another is refused; an unknown bed asks for one', () => {
  const two = garden({ beds: [bed(), bed({ id: 'bed-b', name: 'Bed B', xCm: 300 })] });
  assert.deepEqual(edit(two, { kind: 'bed-positioned', bedId: 'bed-a', position: { xCm: 300, yCm: 100 } }), {
    error: { key: 'editor.positionBlocked' },
  });
  assert.deepEqual(edit(two, { kind: 'bed-positioned', bedId: 'gone', position: { xCm: 0, yCm: 0 } }), {
    error: { key: 'editor.selectBedFirst' },
  });
  const placed = edit(two, { kind: 'bed-positioned', bedId: 'bed-a', position: { xCm: 0, yCm: 0 } }).document;
  assert.deepEqual([placed.beds[0].xCm, placed.beds[0].yCm], [0, 0]);
});

test('a bed removed takes its seedbed links with it', () => {
  const link = { bedId: 'bed-a', areaId: 'area-a', cropKey: 'lettuce', transplantOnly: true };
  const { document } = edit(garden({ seedbed: { links: [link], manual: [] } }), {
    kind: 'bed-deleted',
    bedId: 'bed-a',
  });
  assert.deepEqual(document.beds, []);
  assert.deepEqual(document.seedbed.links, []);
});

test('a pasted bed takes the next id and a free place, and a full garden refuses it', () => {
  const pasted = edit(garden(), { kind: 'bed-pasted', copied: { name: 'Bed A', widthCm: 100, lengthCm: 200 } });
  assert.equal(pasted.id, 'new-1');
  const [first, copy] = pasted.document.beds;
  assert.equal(copy.id, 'new-1');
  const apart =
    copy.xCm + copy.widthCm <= first.xCm ||
    first.xCm + first.widthCm <= copy.xCm ||
    copy.yCm + copy.lengthCm <= first.yCm ||
    first.yCm + first.lengthCm <= copy.yCm;
  assert.ok(apart, 'the copy does not overlap the bed');
  const full = garden({ dimensions: { widthCm: 100, lengthCm: 200 }, beds: [bed({ xCm: 0, yCm: 0 })] });
  assert.deepEqual(edit(full, { kind: 'bed-pasted', copied: { name: 'Bed A', widthCm: 100, lengthCm: 200 } }), {
    error: { key: 'editor.noBedSpace' },
  });
});

test('a bed may not grow onto a composter', () => {
  const composter = { id: 'bin-a', name: 'Bin', shape: 'cube', sideCm: 60, xCm: 220, yCm: 100 };
  const withBin = garden({ composters: [composter] });
  assert.deepEqual(
    edit(withBin, { kind: 'bed-saved', bedId: 'bed-a', details: { name: 'Bed A', widthCm: 150, lengthCm: 200 } }),
    { error: { key: 'composter.overlap' } },
  );
});

test('a garden name is trimmed, and an empty or overlong one is refused', () => {
  assert.equal(edit(garden(), { kind: 'renamed', name: '  Allotment ' }).document.name, 'Allotment');
  assert.deepEqual(edit(garden(), { kind: 'renamed', name: '  ' }), { error: { key: 'editor.gardenNameInvalid' } });
  assert.deepEqual(edit(garden(), { kind: 'renamed', name: 'x'.repeat(101) }), {
    error: { key: 'editor.gardenNameInvalid' },
  });
});

test('a bed plan for a bed that is gone is refused, and with a size the bed takes it in the same change', () => {
  const plans = { areaPlan: { version: 6, respectAreaSpacing: false, areas: [] } };
  assert.deepEqual(edit(garden(), { kind: 'bed-planned', bedId: 'gone', plans }), {
    error: { key: 'editor.selectBedFirst' },
  });
  const { document } = edit(garden(), {
    kind: 'bed-planned',
    bedId: 'bed-a',
    plans,
    size: { widthCm: 150, lengthCm: 200 },
  });
  assert.deepEqual([document.beds[0].widthCm, document.beds[0].areaPlan], [150, plans.areaPlan]);
  assert.deepEqual(
    edit(garden(), { kind: 'bed-planned', bedId: 'bed-a', plans, size: { widthCm: 450, lengthCm: 200 } }),
    {
      error: { key: 'editor.bedOutside' },
    },
  );
});

test('a new composter takes the next id; one dragged onto a bed stays; one removed goes', () => {
  const added = edit(garden(), { kind: 'composter-saved', details: { name: 'Bin', shape: 'cube', sideCm: 60 } });
  assert.equal(added.id, 'new-1');
  const composter = added.document.composters.find((item) => item.id === 'new-1');
  const onBed = edit(added.document, { kind: 'composter-moved', id: composter.id, proposed: { xCm: 120, yCm: 150 } });
  assert.equal(onBed.document, added.document);
  assert.deepEqual(edit(added.document, { kind: 'composter-deleted', id: composter.id }).document.composters, []);
});
