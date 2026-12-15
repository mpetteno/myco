import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement, render } from '../../support/ui/dom.mjs';

const { useUndoState } = await loadModule('src/shared/hooks/useUndoState.ts', 'undo-state', { external: ['react'] });

after(cleanupModules);

// Mounts a counter with its history and returns the history as the last render saw it.
async function counter() {
  const seen = {};
  function Counter() {
    Object.assign(seen, useUndoState(0));
    return null;
  }
  await render(createElement(Counter));
  return seen;
}

async function edit(state, times) {
  for (let step = 1; step <= times; step += 1) await act(async () => state.setValue((value) => value + 1));
}

test('after a reset, nothing from before it can be undone or redone', async () => {
  const state = await counter();
  await edit(state, 3);
  await act(async () => state.undo());
  await act(async () => state.reset(10));
  assert.equal(state.value, 10);
  assert.equal(state.canUndo, false);
  assert.equal(state.canRedo, false);
  assert.equal(state.undo(), null);
  assert.equal(state.redo(), null);
});

test('after 21 edits only the last 20 can be undone', async () => {
  const state = await counter();
  await edit(state, 21);
  const undone = [];
  await act(async () => {
    for (let value = state.undo(); value !== null; value = state.undo()) undone.push(value);
  });
  assert.equal(undone.length, 20);
  assert.equal(undone.at(-1), 1);
});
