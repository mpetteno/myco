/*
 * The crop editor's draft: what each row is beside the draft as loaded (rowStatus and
 * draftChanged), and the reducer the editor changes it through, one named action at a time.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/reference.ts', 'crop-draft-model');
after(cleanupModules);

// The reducer's module, built by the tests that use it.
const reducerModule = () => loadModule('src/features/catalogue/plants/utils/cropDraftReducer.ts', 'crop-draft-reducer');

// A draft as loaded: a saved depth of the crop, a companion rule it inherits, a calendar entry.
const initial = {
  details: { name: 'Watermelon', notes: '' },
  rows: [
    {
      key: 'depth',
      table: 'plant_depths',
      values: { planting_method: 'seed', depth_cm: '2', notes: '' },
      original: { id: 'depth', version: 2, planting_method: 'seed', depth_cm: 2, notes: '' },
      inherited: false,
      removed: false,
      windows: [],
    },
    {
      key: 'rule',
      table: 'companion_rules',
      values: { target: 'plant:other', relationship: 'companion', notes: '' },
      source: { id: 'rule', version: 1, relationship: 'companion', notes: '' },
      inherited: true,
      removed: false,
      windows: [],
    },
    {
      key: 'entry',
      table: 'plant_calendar_entries',
      values: { calendar_profile_id: 'calendar', activity: 'direct_sowing', planting_method: 'seed', notes: '' },
      original: { id: 'entry', version: 1, activity: 'direct_sowing' },
      inherited: false,
      removed: false,
      windows: [{ start_month: 4, end_month: 6 }],
    },
  ],
};

// `draft` with the row `key` changed by `change`.
const withRow = (draft, key, change) => ({
  ...draft,
  rows: draft.rows.map((row) => (row.key === key ? { ...row, ...change } : row)),
});

const depthValues = (depth) => ({ planting_method: 'seed', depth_cm: depth, notes: '' });

test('each row of a crop draft is unchanged, changed, overridden, new or removed beside the draft as loaded', () => {
  const of = (draft, key) =>
    model.rowStatus(
      draft.rows.find((row) => row.key === key),
      initial,
    );
  assert.equal(of(initial, 'depth'), 'unchanged');
  assert.equal(of(withRow(initial, 'depth', { values: depthValues('3') }), 'depth'), 'changed');
  assert.equal(of(withRow(initial, 'entry', { windows: [{ start_month: 4, end_month: 7 }] }), 'entry'), 'changed');
  const moved = { target: 'plant:other', relationship: 'caution', notes: '' };
  assert.equal(of(withRow(initial, 'rule', { values: moved }), 'rule'), 'overridden');
  assert.equal(of(withRow(initial, 'depth', { removed: true }), 'depth'), 'removed');
  const added = {
    ...initial,
    rows: [
      ...initial.rows,
      { key: 'new', table: 'plant_depths', values: depthValues('1'), inherited: false, removed: false, windows: [] },
    ],
  };
  assert.equal(of(added, 'new'), 'new');
});

test('a crop draft has changed when a detail or a row differs from the draft as loaded, and not once changed back', () => {
  assert.equal(model.draftChanged(structuredClone(initial), initial), false);
  assert.equal(model.draftChanged({ ...initial, details: { ...initial.details, name: 'Melon' } }, initial), true);
  const changed = withRow(initial, 'depth', { values: depthValues('3') });
  assert.equal(model.draftChanged(changed, initial), true);
  assert.equal(model.draftChanged(withRow(changed, 'depth', { values: depthValues('2') }), initial), false);
});

test('the crop draft reducer makes each named change and resets to the draft as loaded', async () => {
  const { cropDraftReducer } = await reducerModule();
  assert.equal(cropDraftReducer(undefined, { type: 'changeDetail', key: 'name', value: 'Melon' }), undefined);
  let state = cropDraftReducer(undefined, { type: 'loaded', initial });
  assert.deepEqual(state, { initial, draft: initial });
  const step = (action) => (state = cropDraftReducer(state, action));
  step({ type: 'changeDetail', key: 'name', value: 'Melon' });
  assert.equal(state.draft.details.name, 'Melon');
  step({ type: 'changeRowValue', key: 'depth', field: 'depth_cm', value: '3' });
  assert.equal(state.draft.rows[0].values.depth_cm, '3');
  step({ type: 'changeRow', key: 'entry', values: { windows: [] } });
  assert.deepEqual(state.draft.rows[2].windows, []);
  step({ type: 'addCalendarActivity', key: 'added', profileId: 'calendar' });
  assert.equal(state.draft.rows.at(-1).key, 'added');
  assert.equal(state.draft.rows.at(-1).values.activity, 'direct_sowing');
  step({ type: 'removeRow', key: 'added' });
  assert.equal(
    state.draft.rows.some((row) => row.key === 'added'),
    false,
    'a row the draft added goes',
  );
  step({ type: 'removeRow', key: 'depth' });
  assert.equal(state.draft.rows[0].removed, true, 'a saved row is marked removed');
  step({ type: 'linkRelationship', table: 'companion_rules', target: 'plant:other', relationship: 'caution' });
  assert.equal(state.draft.rows[1].values.relationship, 'caution');
  step({ type: 'removeRelationship', key: 'rule' });
  assert.deepEqual(state.draft.rows[1], initial.rows[1], 'an inherited rule comes back as loaded');
  step({ type: 'reset' });
  assert.deepEqual(state.draft, initial);
  assert.notEqual(state.draft, initial, 'the draft is a copy of the one loaded');
});

test('two changes made in one event both reach the crop draft', async () => {
  const { cropDraftReducer } = await reducerModule();
  const loaded = cropDraftReducer(undefined, { type: 'loaded', initial });
  const state = [
    { type: 'changeDetail', key: 'notes', value: 'Sweet' },
    { type: 'linkRelationship', table: 'rotation_rules', target: 'family:family', relationship: 'avoid_after' },
  ].reduce((current, action) => cropDraftReducer(current, action), loaded);
  assert.equal(state.draft.details.notes, 'Sweet');
  assert.ok(state.draft.rows.some((row) => row.table === 'rotation_rules' && row.values.target === 'family:family'));
});

const pureLink = { todo: 'red: a linked relationship takes its key from the action (Stage 6zh review)' };

test('the crop draft reducer is pure: one state and one link give one next state', pureLink, async () => {
  const { cropDraftReducer } = await reducerModule();
  const loaded = cropDraftReducer(undefined, { type: 'loaded', initial });
  const link = {
    type: 'linkRelationship',
    table: 'rotation_rules',
    target: 'family:family',
    relationship: 'avoid_after',
    key: 'linked',
  };
  const next = cropDraftReducer(loaded, link);
  assert.deepEqual(cropDraftReducer(loaded, link), next);
  assert.equal(next.draft.rows.at(-1).key, 'linked');
});

const savedAsWritten = { todo: 'red: a draft saved but not read again shows what was written (Stage 6zh review)' };

test(
  'a crop draft saved but not read again drops its removed rows and holds its overrides as its own',
  savedAsWritten,
  async () => {
    const { cropDraftReducer } = await reducerModule();
    const { draftChanged, rowStatus } = model;
    let state = cropDraftReducer(undefined, { type: 'loaded', initial });
    const step = (action) => (state = cropDraftReducer(state, action));
    step({ type: 'removeRow', key: 'entry' });
    step({
      type: 'linkRelationship',
      table: 'companion_rules',
      target: 'plant:other',
      relationship: 'caution',
      key: 'k',
    });
    step({ type: 'saved' });
    assert.equal(
      state.draft.rows.some((row) => row.key === 'entry'),
      false,
      'the removed entry is gone',
    );
    const rule = state.draft.rows.find((row) => row.key === 'rule');
    assert.equal(rule.values.relationship, 'caution');
    assert.equal(rule.inherited, false, 'the override is the crop’s own now');
    assert.equal(rowStatus(rule, state.initial), 'unchanged');
    assert.equal(draftChanged(state.draft, state.initial), false);
  },
);
