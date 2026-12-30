/*
 * The edits of a garden document as one pure function: each change is checked against the
 * document it is made on, and comes back as the new document, with the id of what it added, or
 * as the reason it is refused. A drag that may not go anywhere gives the same document back.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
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

test('the crops of an area planted in turns are linked as transplants, once', () => {
  const plan = patternPlan(patternArea('alternating', { succession: { turns: 3 } }));
  const planned = edit(garden(), { kind: 'bed-planned', bedId: 'bed-a', plans: { areaPlan: plan } }).document;
  const link = (cropKey) => ({ bedId: 'bed-a', areaId: 'area-a', cropKey, transplantOnly: true });
  assert.deepEqual(planned.seedbed, { links: [link('crop-a'), link('crop-b')], manual: [] });
  const wider = patternPlan(patternArea('alternating', { succession: { turns: 2 } }));
  assert.equal(
    edit(planned, { kind: 'bed-planned', bedId: 'bed-a', plans: { areaPlan: wider } }).document.seedbed,
    planned.seedbed,
    'the links there are stay as they are',
  );
});

test('the areas of a bed are numbered as drawn after its plan or its size changes', () => {
  const at = (id, xCm, yCm) => patternArea('single', { id, xCm, yCm, widthCm: 50, lengthCm: 50, rowCount: 1 });
  const numbered = ({ document }) => document.beds[0].areaPlan.areas.map(({ id }) => id);
  const areaPlan = patternPlan(at('below', 0, 100), at('right', 50, 0), at('first', 0, 0));
  const planned = edit(garden(), { kind: 'bed-planned', bedId: 'bed-a', plans: { areaPlan } });
  assert.deepEqual(numbered(planned), ['first', 'right', 'below']);
  const bounds = { xCm: 100, yCm: 100, widthCm: 300, lengthCm: 200 };
  const wider = edit(planned.document, { kind: 'bed-resized', bedId: 'bed-a', bounds });
  assert.deepEqual(numbered(wider), ['first', 'below', 'right']);
});

// The document once the plan of its bed is the area alone.
const withArea = (document, area) =>
  edit(document, { kind: 'bed-planned', bedId: 'bed-a', plans: { areaPlan: patternPlan(area) } }).document;

// The document once crops of the area go in by the method.
const choose = (document, cropKeys, method) =>
  edit(document, { kind: 'crops-established', choice: { bedId: 'bed-a', areaId: 'area-a', cropKeys, method } })
    .document;

// The crops the seedbed has a link for.
const linked = ({ seedbed }) => seedbed.links.map(({ cropKey }) => cropKey);

test('a crop new to its area is linked as a transplant', () => {
  const first = withArea(garden(), patternArea('single'));
  const link = (cropKey) => ({ bedId: 'bed-a', areaId: 'area-a', cropKey, transplantOnly: true });
  assert.deepEqual(first.seedbed, { links: linked(first).map(link), manual: [] });
  assert.equal(linked(first).length, 1);
});

test('a crop switched to sowing in place stays so while its area changes', () => {
  const first = withArea(garden(), patternArea('single'));
  const sown = { ...first, seedbed: { links: [], manual: [] } };
  assert.deepEqual(
    withArea(sown, patternArea('single', { widthCm: 90 })).seedbed.links,
    [],
    'the area only changes size',
  );
  assert.deepEqual(
    linked(withArea(sown, patternArea('alternating'))),
    ['crop-a', 'crop-b'].filter((key) => key !== linked(first)[0]),
    'only the crop added',
  );
});

test('a crop of an area is switched to sowing in place and back, and the others stay as they are', () => {
  const both = withArea(garden(), patternArea('alternating'));
  const oneSown = choose(both, ['crop-a'], 'direct');
  assert.deepEqual(linked(oneSown), ['crop-b']);
  assert.deepEqual(linked(choose(oneSown, ['crop-a'], 'transplant')), ['crop-b', 'crop-a']);
});

test('a method chosen that changes nothing gives the same document back', () => {
  const both = withArea(garden(), patternArea('alternating'));
  assert.equal(choose(both, ['crop-a'], 'transplant'), both, 'it is transplanted already');
  const oneSown = choose(both, ['crop-a'], 'direct');
  assert.equal(choose(oneSown, ['crop-a'], 'direct'), oneSown);
  assert.equal(choose(oneSown, ['crop-gone'], 'transplant'), oneSown, 'the area does not grow it');
  assert.equal(
    edit(oneSown, {
      kind: 'crops-established',
      choice: { bedId: 'bed-a', areaId: 'area-gone', cropKeys: ['crop-a'], method: 'transplant' },
    }).document,
    oneSown,
  );
  // A link that stays keeps what the planner marked on it.
  const marked = {
    ...both,
    seedbed: { ...both.seedbed, links: both.seedbed.links.map((link) => ({ ...link, sowingManagedInPlanner: true })) },
  };
  assert.equal(choose(marked, ['crop-a', 'crop-b'], 'transplant'), marked);
});

test('an area in turns whose last transplanted crop is sown in place is planted at once', () => {
  const inTurns = patternPlan(patternArea('alternating', { succession: { turns: 3 } }));
  const planned = edit(garden(), { kind: 'bed-planned', bedId: 'bed-a', plans: { areaPlan: inTurns } }).document;
  const sow = (document, cropKey) =>
    edit(document, {
      kind: 'crops-established',
      choice: { bedId: 'bed-a', areaId: 'area-a', cropKeys: [cropKey], method: 'direct' },
    }).document;
  const one = sow(planned, 'crop-a');
  assert.deepEqual(one.beds[0].areaPlan.areas[0].succession, { turns: 3 }, 'the other crop is still transplanted');
  const none = sow(one, 'crop-b');
  assert.deepEqual(none.seedbed.links, []);
  assert.equal('succession' in none.beds[0].areaPlan.areas[0], false);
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
