/*
 * Recording what happened to the plants of a recorded bed, as one reducer: the selection mode,
 * the area and the plants picked, the crop shortcut, the list of positions, the action chosen
 * and its fields. Leaving the mode clears all of them; another recorded layout drops the action
 * and the picked plants.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const todo = { todo: 'red: the plant outcome of a recorded bed changes through one reducer (Stage 6)' };

// Until the reducer exists, the tests below are todo and fail on its absence.
const { outcomeReducer, outcomeStart } = await loadModule(
  'src/features/actual-state/utils/plantOutcome.ts',
  'plant-outcome',
).catch(() => ({}));

after(cleanupModules);

const today = '2026-04-02';

const apply = (state, ...events) => events.reduce(outcomeReducer, state);

const fresh = { date: today, notes: '', weights: {} };

test('the mode starts off, with today in the fields', todo, () => {
  assert.deepEqual(outcomeStart(today), {
    selecting: false,
    kind: undefined,
    fields: fresh,
    saved: false,
    area: undefined,
    positions: [],
    cropKey: '',
    positionList: false,
  });
});

test('turning the mode on picks the area it starts on, with no plants yet', todo, () => {
  const done = { ...outcomeStart(today), saved: true, fields: { ...fresh, notes: 'old' } };
  const on = apply(done, { type: 'toggled', area: 'rows', today });
  assert.equal(on.selecting, true);
  assert.equal(on.saved, false, 'a new outcome drops the last one saved');
  assert.deepEqual(on.fields, fresh);
  assert.equal(on.area, 'rows');
  assert.deepEqual(on.positions, []);
  assert.equal(on.cropKey, '');
});

test('turning the mode off clears the area, the plants, the list, the action and the fields', todo, () => {
  const busy = apply(
    outcomeStart(today),
    { type: 'toggled', area: 'rows', today },
    { type: 'positionToggled', id: 'a' },
    { type: 'positionListShown', open: true },
    { type: 'kindChosen', kind: 'picked' },
    { type: 'fieldsChanged', fields: { ...fresh, notes: 'Two baskets' } },
  );
  assert.deepEqual(apply(busy, { type: 'toggled', area: undefined, today }), outcomeStart(today));
});

test('another area drops the plants and the crop shortcut', todo, () => {
  const busy = apply(
    outcomeStart(today),
    { type: 'toggled', area: 'rows', today },
    { type: 'cropChosen', key: 'leek' },
    { type: 'positionsAdded', positions: ['a', 'b'] },
  );
  const moved = apply(busy, { type: 'areaChanged', area: 'other' });
  assert.equal(moved.area, 'other');
  assert.deepEqual(moved.positions, []);
  assert.equal(moved.cropKey, '');
  assert.equal(apply(busy, { type: 'areaChanged', area: undefined }).area, undefined);
});

test('plants are toggled one by one, added and taken away by crop, or chosen whole', todo, () => {
  const on = apply(outcomeStart(today), { type: 'toggled', area: 'rows', today });
  const one = apply(on, { type: 'positionToggled', id: 'a' }, { type: 'positionToggled', id: 'b' });
  assert.deepEqual(one.positions, ['a', 'b']);
  assert.deepEqual(apply(one, { type: 'positionToggled', id: 'a' }).positions, ['b']);
  assert.deepEqual(apply(one, { type: 'positionsAdded', positions: ['b', 'c'] }).positions, ['a', 'b', 'c']);
  assert.deepEqual(apply(one, { type: 'positionsRemoved', positions: ['a', 'z'] }).positions, ['b']);
  assert.deepEqual(apply(one, { type: 'positionsChosen', positions: ['z'] }).positions, ['z']);
  assert.deepEqual(apply(one, { type: 'positionsChosen', positions: [] }).positions, []);
});

test('an area with no plants left is dropped', todo, () => {
  const on = apply(outcomeStart(today), { type: 'toggled', area: 'rows', today });
  assert.equal(apply(on, { type: 'areaEmptied' }).area, undefined);
});

test('a reload asked by the form drops the action and the plants, and keeps the mode', todo, () => {
  const busy = apply(
    outcomeStart(today),
    { type: 'toggled', area: 'rows', today },
    { type: 'positionToggled', id: 'a' },
    { type: 'kindChosen', kind: 'harvested' },
  );
  const reloaded = apply(busy, { type: 'reloadAsked' });
  assert.equal(reloaded.kind, undefined);
  assert.deepEqual(reloaded.positions, []);
  assert.equal(reloaded.selecting, true);
  assert.equal(reloaded.area, 'rows');
});

test('a saved outcome leaves the mode and says it was saved', todo, () => {
  const busy = apply(
    outcomeStart(today),
    { type: 'toggled', area: 'rows', today },
    { type: 'positionToggled', id: 'a' },
    { type: 'kindChosen', kind: 'dead' },
  );
  const finished = apply(busy, { type: 'finished', today });
  assert.deepEqual(finished, { ...outcomeStart(today), saved: true });
});

test(
  'another recorded layout drops the action, the plants and the list, and keeps the mode and the fields',
  todo,
  () => {
    const busy = apply(
      outcomeStart(today),
      { type: 'toggled', area: 'rows', today },
      { type: 'positionToggled', id: 'a' },
      { type: 'positionListShown', open: true },
      { type: 'kindChosen', kind: 'picked' },
      { type: 'fieldsChanged', fields: { ...fresh, notes: 'Kept' } },
    );
    const next = apply(busy, { type: 'layoutChanged' });
    assert.equal(next.kind, undefined);
    assert.deepEqual(next.positions, []);
    assert.equal(next.positionList, false);
    assert.equal(next.selecting, true);
    assert.equal(next.area, 'rows');
    assert.equal(next.fields.notes, 'Kept');
  },
);
