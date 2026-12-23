/*
 * The crop draft on top of what a press whose answer was lost wrote: the next save changes only
 * the rest, whatever the person did to each row meanwhile.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { loadModule, cleanupModules } from '../../support/loader.mjs';

const { onWhatWasWritten, writtenDraft, cropChanges } = await loadModule(
  'tests/support/modules/written-crop.ts',
  'written-crop',
);

after(cleanupModules);

const details = { name: 'Crimson Sweet', notes: '' };

const row = (key, values, extra = {}) => ({
  key,
  table: 'plant_calendar_entries',
  values: { calendar_profile_id: 'italy', activity: 'harvest', planting_method: 'seed', notes: '', ...values },
  original: undefined,
  source: undefined,
  inherited: false,
  removed: false,
  windows: [{ start_month: 4, end_month: 5 }],
  ...extra,
});

const depth = (values, extra = {}) => ({
  ...row('depth-seed', {}, extra),
  table: 'plant_depths',
  values: { planting_method: 'seed', depth_cm: '', notes: '', ...values },
  windows: [],
});

// What the database answers to a draft's changes: a new row gets an id, a removed one nothing.
const answered = (draft, initialDraft) =>
  new Map(
    cropChanges(draft, initialDraft, 'crop', 'cultivar').map(({ key, change }) => [
      key,
      change.remove ? null : { id: change.id ?? `new-${key}`, version: (change.version ?? 0) + 1 },
    ]),
  );

// The changes the press after a lost one sends: `loaded` was sent as `sent`, and now is `now`.
function changesAfter(loaded, sent, now) {
  const state = { initialDraft: { details, rows: loaded }, draft: { details, rows: sent } };
  const next = onWhatWasWritten({ details, rows: now }, state, answered(state.draft, state.initialDraft));
  return cropChanges(next.draft, next.initialDraft, 'crop', 'cultivar').map(({ change }) => ({
    id: change.id,
    version: change.version,
    remove: change.remove,
    notes: change.details.notes,
  }));
}

const own = row('own', {}, { original: { id: 'own', version: 3 } });
const inherited = row('inherited', {}, { source: { id: 'crop-row', version: 1 }, inherited: true });
const noted = (item, notes) => ({ ...item, values: { ...item.values, notes } });

test('a row the press changed is not sent again, and is changed at its new version', () => {
  assert.deepEqual(changesAfter([own], [noted(own, 'a')], [noted(own, 'a')]), []);
  assert.deepEqual(changesAfter([own], [noted(own, 'a')], [noted(own, 'b')]), [
    { id: 'own', version: 4, remove: false, notes: 'b' },
  ]);
  assert.deepEqual(changesAfter([own], [noted(own, 'a')], [own]), [
    { id: 'own', version: 4, remove: false, notes: '' },
  ]);
});

test('a row the press added is changed or removed, not added again', () => {
  const added = row('added', {});
  assert.deepEqual(changesAfter([], [added], [added]), []);
  assert.deepEqual(changesAfter([], [added], [noted(added, 'b')]), [
    { id: 'new-added', version: 1, remove: false, notes: 'b' },
  ]);
  assert.deepEqual(changesAfter([], [added], []), [{ id: 'new-added', version: 1, remove: true, notes: '' }]);
});

test('a row the press removed stays removed, or is added again when it was put back', () => {
  const removed = { ...own, removed: true };
  assert.deepEqual(changesAfter([own], [removed], [removed]), []);
  assert.deepEqual(changesAfter([own], [removed], [own]), [{ id: null, version: null, remove: false, notes: '' }]);
});

test('an override the press wrote goes when the inherited row is wanted again', () => {
  assert.deepEqual(changesAfter([inherited], [noted(inherited, 'a')], [noted(inherited, 'a')]), []);
  assert.deepEqual(changesAfter([inherited], [noted(inherited, 'a')], [inherited]), [
    { id: 'new-inherited', version: 1, remove: true, notes: '' },
  ]);
});

test('a planting depth emptied, or written again after it was emptied', () => {
  const saved = depth({ depth_cm: '2' }, { original: { id: 'depth', version: 1 } });
  const empty = { ...saved, values: { ...saved.values, depth_cm: '' } };
  assert.deepEqual(changesAfter([saved], [empty], [empty]), []);
  assert.deepEqual(changesAfter([saved], [empty], [saved]), [{ id: null, version: null, remove: false, notes: '' }]);
  const typed = depth({ depth_cm: '3' });
  assert.deepEqual(changesAfter([depth()], [typed], [depth()]), [
    { id: 'new-depth-seed', version: 1, remove: true, notes: '' },
  ]);
});

test('a row added after the press is the only one sent', () => {
  const later = row('later', {});
  assert.deepEqual(changesAfter([own], [noted(own, 'a')], [noted(own, 'a'), later]), [
    { id: null, version: null, remove: false, notes: '' },
  ]);
});

test('a save that answers no rows still leaves the draft as written', () => {
  const state = {
    initialDraft: { details, rows: [own, inherited] },
    draft: { details, rows: [{ ...own, removed: true }, noted(inherited, 'a')] },
  };
  assert.deepEqual(
    writtenDraft(state).rows.map((item) => [item.key, item.inherited]),
    [['inherited', false]],
  );
});

test(
  'a row taken away goes before one added: the two may be of the same activity',
  { todo: 'red: in the order of the draft' },
  () => {
    const loaded = { details, rows: [] };
    const added = row('mine', { activity: 'harvest' });
    const press = { draft: { details, rows: [added] }, initialDraft: loaded };
    const now = { details, rows: [row('again', { activity: 'harvest' })] };
    const next = onWhatWasWritten(now, press, new Map([['mine', { id: 'saved', version: 1 }]]));
    assert.deepEqual(
      cropChanges(next.draft, next.initialDraft, 'crop', 'cultivar').map(({ change }) => !!change.remove),
      [true, false],
    );
  },
);
