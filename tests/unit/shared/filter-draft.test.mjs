/*
 * The draft of a phone's filter sheet, one rule for the work calendar, the notes and Actual
 * state: the sheet starts on the filters applied, its changes wait in a draft, and the list
 * follows only when it is applied. With no sheet open a change applies at once.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

after(cleanupModules);

const load = () => loadModule('src/shared/ui/filterDraft.ts', 'filter-draft');

const empty = { place: '', kind: '' };

const applied = { place: 'bed', kind: 'care' };

test('a started sheet drafts the filters applied; its changes wait until it is applied', async () => {
  const { filterDraft, shownFilters } = await load();
  let state = filterDraft({ applied }, { type: 'started' });
  assert.deepEqual(state, { applied, draft: applied });
  state = filterDraft(state, { type: 'changed', change: { kind: 'harvest' } });
  assert.deepEqual(state.applied, applied);
  assert.deepEqual(shownFilters(state), { place: 'bed', kind: 'harvest' });
  state = filterDraft(state, { type: 'applied' });
  assert.deepEqual(state, { applied: { place: 'bed', kind: 'harvest' } });
  assert.deepEqual(shownFilters(state), state.applied);
});

test('with no sheet open, a change applies at once', async () => {
  const { filterDraft } = await load();
  assert.deepEqual(filterDraft({ applied }, { type: 'changed', change: { place: '' } }), {
    applied: { place: '', kind: 'care' },
  });
});

test('Clear empties the draft alone, and closing drops it with the filters as they were', async () => {
  const { filterDraft } = await load();
  const open = filterDraft({ applied }, { type: 'started' });
  const cleared = filterDraft(open, { type: 'cleared', empty });
  assert.deepEqual(cleared, { applied, draft: empty });
  assert.deepEqual(filterDraft(cleared, { type: 'closed' }), { applied });
});

test('applying with no sheet open changes nothing, and keeps the filters applied as they were', async () => {
  const { filterDraft } = await load();
  const state = { applied };
  const result = filterDraft(state, { type: 'applied' });
  assert.equal(result, state);
  // A sheet applied unchanged keeps the very filters, so a screen that reacts to new ones sees none.
  const unchanged = filterDraft(filterDraft(state, { type: 'started' }), { type: 'applied' });
  assert.equal(unchanged.applied, applied);
});
