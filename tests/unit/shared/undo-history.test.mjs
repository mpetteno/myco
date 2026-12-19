/*
 * A value with its Undo and Redo, as plain data: up to 20 earlier values. A value with the same
 * JSON text as the present one is no change. Undo and Redo with nothing to step to give null.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const todo = { todo: 'red: one pure Undo history (Stage 6)' };

const history = await loadModule('tests/unit/shared/undo-history-modules.ts', 'undo-history').catch(() => ({}));

after(cleanupModules);

test('a change is recorded, undone and redone, and a new change drops what could be redone', todo, () => {
  const { startHistory, recorded, undone, redone } = history;
  const one = recorded(startHistory({ n: 0 }), { n: 1 });
  const two = recorded(one, { n: 2 });
  const back = undone(two);
  assert.deepEqual(back.present, { n: 1 });
  assert.deepEqual(redone(back).present, { n: 2 });
  const other = recorded(back, { n: 3 });
  assert.equal(redone(other), null);
  assert.deepEqual(undone(other).present, { n: 1 });
});

test('a value with the same text is no change, and nothing to step to gives null', todo, () => {
  const { startHistory, recorded, undone, redone } = history;
  const start = startHistory({ n: 0 });
  assert.equal(recorded(start, { n: 0 }), null);
  assert.equal(undone(start), null);
  assert.equal(redone(start), null);
});

test('only the last 20 changes can be undone', todo, () => {
  const { UNDO_STEPS, startHistory, recorded, undone } = history;
  let state = startHistory(0);
  for (let value = 1; value <= 21; value += 1) state = recorded(state, value);
  let steps = 0;
  for (let back = undone(state); back; back = undone(back)) {
    steps += 1;
    state = back;
  }
  assert.equal(UNDO_STEPS, 20);
  assert.equal(steps, 20);
  assert.equal(state.present, 1);
});
