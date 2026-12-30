/*
 * Recording what happened to the plants of a recorded bed, as one reducer: the selection mode,
 * the area worked on, the plants picked in any area, the crop shortcut, the list of positions, the action chosen
 * and its fields. Leaving the mode clears all of them; another recorded layout drops the action
 * and the picked plants.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { outcomeReducer, outcomeStart, pickedAmong, pickedCrops, plantCount, plantsOf, positionSets } = await loadModule(
  'src/features/actual-state/utils/plantOutcome.ts',
  'plant-outcome',
);

after(cleanupModules);

const today = '2026-04-02';

const apply = (state, ...events) => events.reduce(outcomeReducer, state);

// Picked plants as they are held: the positions of each area.
const plants = (areas) => Object.entries(areas).map(([areaId, positions]) => ({ areaId, positions }));

const toggle = (areaId, positionId) => ({ type: 'plantToggled', plant: { areaId, positionId } });

const fresh = { date: today, notes: '', weights: {} };

test('the mode starts off, with today in the fields', () => {
  assert.deepEqual(outcomeStart(today), {
    selecting: false,
    kind: undefined,
    fields: fresh,
    saved: false,
    area: undefined,
    plants: [],
    cropKey: '',
    positionListOpen: false,
  });
});

test('turning the mode on picks the area it starts on, with no plants yet', () => {
  const done = { ...outcomeStart(today), saved: true, fields: { ...fresh, notes: 'old' } };
  const on = apply(done, { type: 'toggled', area: 'rows', today });
  assert.equal(on.selecting, true);
  assert.equal(on.saved, false, 'a new outcome drops the last one saved');
  assert.deepEqual(on.fields, fresh);
  assert.equal(on.area, 'rows');
  assert.deepEqual(on.plants, []);
  assert.equal(on.cropKey, '');
});

test('turning the mode off clears the area, the plants, the list, the action and the fields', () => {
  const busy = apply(
    outcomeStart(today),
    { type: 'toggled', area: 'rows', today },
    toggle('rows', 'a'),
    { type: 'positionListShown', open: true },
    { type: 'kindChosen', kind: 'picked' },
    { type: 'fieldsChanged', fields: { ...fresh, notes: 'Two baskets' } },
  );
  assert.deepEqual(apply(busy, { type: 'toggled', area: undefined, today }), outcomeStart(today));
});

test('another area drops the crop shortcut and keeps the plants', () => {
  const busy = apply(
    outcomeStart(today),
    { type: 'toggled', area: 'rows', today },
    { type: 'cropChosen', key: 'leek' },
    { type: 'plantsAdded', plants: plants({ rows: ['a', 'b'] }) },
  );
  assert.equal(apply(busy, { type: 'areaChanged', area: 'rows' }).cropKey, 'leek');
  const moved = apply(busy, { type: 'areaChanged', area: 'other' });
  assert.equal(moved.area, 'other');
  assert.deepEqual(moved.plants, plants({ rows: ['a', 'b'] }));
  assert.equal(moved.cropKey, '');
  assert.equal(apply(busy, { type: 'areaChanged', area: undefined }).area, undefined);
});

test('a plant picked in another area joins those picked, and the shortcuts move there', () => {
  const on = apply(outcomeStart(today), { type: 'toggled', area: 'rows', today });
  // The same position in two areas is two plants.
  const two = apply(on, toggle('rows', 'a'), toggle('other', 'a'));
  assert.deepEqual(two.plants, plants({ rows: ['a'], other: ['a'] }));
  assert.equal(two.area, 'other');
});

test('the only plant picked in an area taken away drops the area from those picked and moves the shortcuts there', () => {
  const on = apply(outcomeStart(today), { type: 'toggled', area: 'rows', today });
  const two = apply(on, toggle('rows', 'a'), toggle('other', 'a'));
  const one = apply(two, toggle('rows', 'a'));
  assert.deepEqual(one.plants, plants({ other: ['a'] }), 'an area left with none is dropped');
  assert.equal(one.area, 'rows');
});

test('plants are added and taken away by crop, chosen by row, or cleared', () => {
  const on = apply(outcomeStart(today), toggle('rows', 'a'), toggle('rows', 'b'));
  const added = apply(on, { type: 'plantsAdded', plants: plants({ rows: ['b', 'c'], other: ['a'] }) });
  assert.deepEqual(added.plants, plants({ rows: ['a', 'b', 'c'], other: ['a'] }));
  const removed = apply(added, {
    type: 'plantsRemoved',
    plants: plants({ rows: ['a', 'z'], other: ['a'], none: ['a'] }),
  });
  assert.deepEqual(removed.plants, plants({ rows: ['b', 'c'] }));
  const byRow = apply(added, { type: 'areaPicked', picked: { areaId: 'rows', positions: ['z'] } });
  assert.deepEqual(byRow.plants, plants({ other: ['a'], rows: ['z'] }), 'the other areas keep theirs');
  assert.deepEqual(
    apply(added, { type: 'areaPicked', picked: { areaId: 'rows', positions: [] } }).plants,
    plants({ other: ['a'] }),
  );
  assert.deepEqual(apply(added, { type: 'plantsCleared' }).plants, []);
});

test('an area with no plants left is dropped', () => {
  const on = apply(outcomeStart(today), { type: 'toggled', area: 'rows', today });
  assert.equal(apply(on, { type: 'areaEmptied' }).area, undefined);
});

test('a reload asked by the form drops the action and the plants, and keeps the mode', () => {
  const busy = apply(outcomeStart(today), { type: 'toggled', area: 'rows', today }, toggle('rows', 'a'), {
    type: 'kindChosen',
    kind: 'harvested',
  });
  const reloaded = apply(busy, { type: 'reloadAsked' });
  assert.equal(reloaded.kind, undefined);
  assert.deepEqual(reloaded.plants, []);
  assert.equal(reloaded.selecting, true);
  assert.equal(reloaded.area, 'rows');
});

test('a saved outcome leaves the mode and says it was saved', () => {
  const busy = apply(outcomeStart(today), { type: 'toggled', area: 'rows', today }, toggle('rows', 'a'), {
    type: 'kindChosen',
    kind: 'dead',
  });
  const finished = apply(busy, { type: 'finished', today });
  assert.deepEqual(finished, { ...outcomeStart(today), saved: true });
});

test('another recorded layout drops the action, the plants and the list, and keeps the mode and the fields', () => {
  const busy = apply(
    outcomeStart(today),
    { type: 'toggled', area: 'rows', today },
    toggle('rows', 'a'),
    { type: 'positionListShown', open: true },
    { type: 'kindChosen', kind: 'picked' },
    { type: 'fieldsChanged', fields: { ...fresh, notes: 'Kept' } },
  );
  const next = apply(busy, { type: 'layoutChanged' });
  assert.equal(next.kind, undefined);
  assert.deepEqual(next.plants, []);
  assert.equal(next.positionListOpen, false);
  assert.equal(next.selecting, true);
  assert.equal(next.area, 'rows');
  assert.equal(next.fields.notes, 'Kept');
});

test('the picked crops come in the order of their first picked plant, each with its plants by area', () => {
  const leek = { id: 'leek', name: 'Leek' };
  const garlic = { id: 'garlic', name: 'Garlic' };
  const point = (areaId, positionId, crop) => ({ areaId, positionId, crop });
  const points = [
    point('one', 'p1', leek),
    point('one', 'p2', garlic),
    point('one', 'p3', leek),
    point('two', 'p1', garlic),
    point('two', 'p2', leek),
  ];
  const picked = positionSets(plants({ one: ['p2', 'p3'], two: ['p2'] }));

  assert.deepEqual(
    [...pickedCrops(points, picked)].map(([key, { crop, areas }]) => [key, crop.name, areas]),
    [
      ['garlic', 'Garlic', plants({ one: ['p2'] })],
      ['leek', 'Leek', plants({ one: ['p3'], two: ['p2'] })],
    ],
  );
  assert.equal(pickedCrops(points, new Map()).size, 0);
  assert.equal(plantCount(plantsOf(points)), 5);
  assert.equal(pickedAmong(plantsOf(points), picked), 3);
});
