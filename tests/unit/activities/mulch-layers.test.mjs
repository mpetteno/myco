/*
 * A mulch laid a layer at a time in the plan of a draft: what is proposed for each layer, how it is
 * named and written, when it waits, how it can be laid otherwise, and what leaves the draft with it.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { draftProposals } = await loadModule('src/domain/activities/draftProposals.ts', 'layer-proposals');

const { mulchLaidPlaces, otherStaging, waitsForLayers, withMulchStaging } = await loadModule(
  'src/domain/activities/mulchLayers.ts',
  'mulch-layers',
);

const { undoDraftActivityChanges } = await loadModule(
  'src/domain/activities/undoDraftActivityChanges.ts',
  'layer-removal',
);

const { orderWorkDone } = await loadModule('src/domain/activities/activityOrder.ts', 'layer-order');

const { generateActivityWork } = await loadModule('src/domain/activities/activityWork.ts', 'layer-work');

after(cleanupModules);

const layer = (name, area) => ({ id: `${name}-${area}`, material: { id: name, name, notes: '', version: 1 } });
const stack = (area, ...names) => names.map((name) => layer(name, area));
const ids = ['a', 'b'];

// A bed whose two areas have the given layers.
const garden = (names, values = {}) => ({
  id: 'garden',
  version: 4,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [
    {
      ...bed,
      areaPlan: patternPlan(...ids.map((id) => patternArea('single', { id, mulch: stack(id, ...names), ...values }))),
    },
  ],
  seedbed: { links: [], manual: [] },
});

const byLayer = { mulchByLayer: true };
const draft = garden(['straw', 'leaves'], byLayer);

const mulching = (area, before, after = ['straw', 'leaves']) => ({
  type: 'mulch',
  bedId: bed.id,
  areaId: area,
  changes: [{ facet: 'mulch', bed: bed.id, area, before: stack(area, ...before), after: stack(area, ...after) }],
});

const review = (before = [], values = {}) => ({
  base: garden(before),
  baseId: 'record',
  baseVersion: 1,
  proposals: ids.map((id) => mulching(id, before)),
  related: [],
  transplantReservations: [],
  ...values,
});

const names = (layers) => layers.map(({ material }) => material.id).join(' ');

const laid = (proposals) =>
  proposals.map(({ changes }) =>
    changes.map(({ area, before, after, layer: part }) => [area, names(before), names(after), part && part.number]),
  );

const planned = (proposal) => ({ ...proposal, id: 'planned', title: 'Mulch', date: '2026-04-01', status: 'planned' });

test('each layer still to lay is one activity for its areas, on those under it', () => {
  assert.deepEqual(laid(draftProposals(draft, review())), [
    ids.map((id) => [id, '', 'straw', 1]),
    ids.map((id) => [id, 'straw', 'straw leaves', 2]),
  ]);
  // The straw is there: the leaves are left. Another mulch goes with the first layer.
  assert.deepEqual(laid(draftProposals(draft, review(['straw']))), [ids.map((id) => [id, 'straw', 'straw leaves', 2])]);
  assert.deepEqual(laid(draftProposals(draft, review(['bark'])))[0], [
    ['a', 'bark', 'straw', 1],
    ['b', 'bark', 'straw', 1],
  ]);
});

test('a mulch of one layer, one that goes, and one laid all at once are one activity', () => {
  const only = garden(['straw'], byLayer);
  const straw = review([], { proposals: ids.map((id) => mulching(id, [], ['straw'])) });
  assert.deepEqual(laid(draftProposals(only, straw)), [ids.map((id) => [id, '', 'straw', undefined])]);
  const cleared = review(['straw'], { proposals: [mulching('a', ['straw'], [])] });
  assert.deepEqual(laid(draftProposals(garden([], byLayer), cleared)), [[['a', 'straw', '', undefined]]]);
  assert.equal(draftProposals(garden(['straw', 'leaves']), review()).length, 1);
});

test('a layer on the calendar is not proposed again', () => {
  const [straw, leaves] = draftProposals(draft, review());
  assert.deepEqual(draftProposals(draft, review([], { related: [planned(straw)] })), [leaves]);
  assert.deepEqual(draftProposals(draft, review([], { related: [planned(leaves)] })), [straw]);
});

test('the whole mulch on the calendar leaves no layer to propose', () => {
  const [whole] = draftProposals(garden(['straw', 'leaves']), review());
  assert.deepEqual(draftProposals(draft, review([], { related: [planned(whole)] })), []);
});

test('a mulch laid all at once is not proposed while one of its layers is on the calendar', () => {
  const [straw] = draftProposals(draft, review());
  assert.deepEqual(draftProposals(garden(['straw', 'leaves']), review([], { related: [planned(straw)] })), []);
});

test('a layer waits for those under it', () => {
  const [straw, leaves] = draftProposals(draft, review());
  assert.deepEqual([waitsForLayers(straw, garden([])), waitsForLayers(leaves, garden([]))], [false, true]);
  assert.equal(waitsForLayers(leaves, garden(['straw'])), false);
});

test('layers laid together are done from the ground up', () => {
  const [straw, leaves] = draftProposals(draft, review());
  assert.deepEqual(
    orderWorkDone([leaves, straw], (item) => item),
    [straw, leaves],
  );
});

test('the other way to lay it is offered while two layers are still to lay and none is planned', () => {
  const [whole] = draftProposals(garden(['straw', 'leaves']), review());
  const [straw, leaves] = draftProposals(draft, review());
  assert.equal(otherStaging(whole, review()), 'byLayer');
  assert.equal(otherStaging(leaves, review()), 'together');
  assert.equal(otherStaging(leaves, review([], { related: [planned(straw)] })), undefined);
  assert.equal(otherStaging(leaves, review(['straw'])), undefined);
  assert.equal(otherStaging(mulching('a', ['straw']), review(['straw'])), undefined);
  assert.equal(otherStaging({ type: 'care', bedId: bed.id }, review()), undefined);
});

test('it is set in the areas of the mulch alone, and taken away without a trace', () => {
  const places = [{ bedId: bed.id, areaId: 'b' }];
  const document = garden(['straw', 'leaves']);
  const staged = withMulchStaging(document, places, 'byLayer');
  assert.deepEqual(
    staged.beds[0].areaPlan.areas.map(({ mulchByLayer }) => mulchByLayer),
    [undefined, true],
  );
  assert.deepEqual(withMulchStaging(staged, places, 'together'), document);
});

// The layers each area of a garden is left with.
const left = (document) => document.beds[0].areaPlan.areas.map(({ mulch }) => names(mulch));

test('removing the activity of a layer takes that layer only', () => {
  const [straw] = draftProposals(draft, review());
  assert.deepEqual(left(undoDraftActivityChanges(draft, garden([]), straw.changes)), ['leaves', 'leaves']);
});

test('removing the activities of every layer gives back the recorded mulch', () => {
  const [straw, leaves] = draftProposals(draft, review());
  const both = [...straw.changes, ...leaves.changes];
  assert.deepEqual(left(undoDraftActivityChanges(draft, garden(['bark']), both)), ['bark', 'bark']);
});

test('the work of a layer names its material alone', () => {
  const target = { bedId: bed.id, activity: 'mulch', areaIds: ids };
  const text = (of) => generateActivityWork(draft, of).workItems.map((item) => item.text);
  assert.match(text(target)[0], /straw → leaves \(bottom to top\)/);
  assert.match(text({ ...target, layer: 2 })[0], /Apply mulch in .*: leaves, covering/);
});

test('a mulch leaves with layers the areas it lays on, not those it takes the mulch from', () => {
  const change = (area, before, after, facet = 'mulch') => ({ facet, bed: 'bed', area, before, after });
  const changes = [
    change('a', [], stack('a', 'Straw')),
    change('b', stack('b', 'Straw'), []),
    change('c', stack('c', 'Straw'), stack('c', 'Straw', 'Leaves')),
    change('d', null, { pattern: {} }, 'crop'),
  ];
  assert.deepEqual(mulchLaidPlaces(changes), [
    { bedId: 'bed', areaId: 'a' },
    { bedId: 'bed', areaId: 'c' },
  ]);
});
