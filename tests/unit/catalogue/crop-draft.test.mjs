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
const initialDraft = {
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
      values: { target: 'crop:other', relationship: 'companion', notes: '' },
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
      initialDraft,
    );
  assert.equal(of(initialDraft, 'depth'), 'unchanged');
  assert.equal(of(withRow(initialDraft, 'depth', { values: depthValues('3') }), 'depth'), 'changed');
  assert.equal(of(withRow(initialDraft, 'entry', { windows: [{ start_month: 4, end_month: 7 }] }), 'entry'), 'changed');
  const moved = { target: 'crop:other', relationship: 'caution', notes: '' };
  assert.equal(of(withRow(initialDraft, 'rule', { values: moved }), 'rule'), 'overridden');
  assert.equal(of(withRow(initialDraft, 'depth', { removed: true }), 'depth'), 'removed');
  const added = {
    ...initialDraft,
    rows: [
      ...initialDraft.rows,
      { key: 'new', table: 'plant_depths', values: depthValues('1'), inherited: false, removed: false, windows: [] },
    ],
  };
  assert.equal(of(added, 'new'), 'new');
});

test('a crop draft has changed when a detail or a row differs from the draft as loaded, and not once changed back', () => {
  assert.equal(model.draftChanged(structuredClone(initialDraft), initialDraft), false);
  assert.equal(
    model.draftChanged({ ...initialDraft, details: { ...initialDraft.details, name: 'Melon' } }, initialDraft),
    true,
  );
  const changed = withRow(initialDraft, 'depth', { values: depthValues('3') });
  assert.equal(model.draftChanged(changed, initialDraft), true);
  assert.equal(model.draftChanged(withRow(changed, 'depth', { values: depthValues('2') }), initialDraft), false);
});

test('the crop draft reducer makes each named change and resets to the draft as loaded', async () => {
  const { cropDraftReducer } = await reducerModule();
  assert.equal(cropDraftReducer(undefined, { type: 'changeDetail', key: 'name', value: 'Melon' }), undefined);
  let state = cropDraftReducer(undefined, { type: 'loaded', initialDraft });
  assert.deepEqual(state, { initialDraft, draft: initialDraft });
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
  step({ type: 'linkRelationship', table: 'companion_rules', target: 'crop:other', relationship: 'caution' });
  assert.equal(state.draft.rows[1].values.relationship, 'caution');
  step({ type: 'removeRelationship', key: 'rule' });
  assert.deepEqual(state.draft.rows[1], initialDraft.rows[1], 'an inherited rule comes back as loaded');
  step({ type: 'reset' });
  assert.deepEqual(state.draft, initialDraft);
  assert.notEqual(state.draft, initialDraft, 'the draft is a copy of the one loaded');
});

test('two changes made in one event both reach the crop draft', async () => {
  const { cropDraftReducer } = await reducerModule();
  const loaded = cropDraftReducer(undefined, { type: 'loaded', initialDraft });
  const state = [
    { type: 'changeDetail', key: 'notes', value: 'Sweet' },
    { type: 'linkRelationship', table: 'rotation_rules', target: 'family:family', relationship: 'avoid_after' },
  ].reduce((current, action) => cropDraftReducer(current, action), loaded);
  assert.equal(state.draft.details.notes, 'Sweet');
  assert.ok(state.draft.rows.some((row) => row.table === 'rotation_rules' && row.values.target === 'family:family'));
});

test('the crop draft reducer is pure: one state and one link give one next state', async () => {
  const { cropDraftReducer } = await reducerModule();
  const loaded = cropDraftReducer(undefined, { type: 'loaded', initialDraft });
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

test('a crop draft saved but not read again drops its removed rows and holds its overrides as its own', async () => {
  const { cropDraftReducer } = await reducerModule();
  const { draftChanged, rowStatus } = model;
  let state = cropDraftReducer(undefined, { type: 'loaded', initialDraft });
  const step = (action) => (state = cropDraftReducer(state, action));
  step({ type: 'removeRow', key: 'entry' });
  step({
    type: 'linkRelationship',
    table: 'companion_rules',
    target: 'crop:other',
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
  assert.equal(rowStatus(rule, state.initialDraft), 'unchanged');
  assert.equal(draftChanged(state.draft, state.initialDraft), false);
});
