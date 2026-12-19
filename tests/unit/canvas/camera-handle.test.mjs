/*
 * A canvas's camera handle: the screen makes it and presses its moves, the canvas drawn attaches
 * to it and carries them out. A move is a call, so nothing is kept for a canvas attached later.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const todo = { todo: 'red: one camera handle for the canvases (Stage 6)' };

const { cameraHandle } = await loadModule('src/features/canvas/utils/cameraHandle.ts', 'camera-handle').catch(
  () => ({}),
);

after(cleanupModules);

// A handle with a canvas attached that keeps the moves it is asked for.
function attached() {
  const handle = cameraHandle();
  const moves = [];
  handle.attach((move) => moves.push(move));
  return { handle, moves };
}

test('each move reaches the canvas attached, with what it centres on', todo, () => {
  const { handle, moves } = attached();
  handle.zoomIn();
  handle.zoomOut();
  handle.focus('bed-a');
  handle.fit();
  handle.focus(undefined);
  assert.deepEqual(moves, [
    { action: 'zoom-in' },
    { action: 'zoom-out' },
    { action: 'focus', targetId: 'bed-a' },
    { action: 'fit' },
    { action: 'focus', targetId: undefined },
  ]);
});

test('a move with no canvas attached is dropped, and a canvas attached later gets nothing', todo, () => {
  const handle = cameraHandle();
  handle.focus('bed-a');
  const moves = [];
  handle.attach((move) => moves.push(move));
  assert.deepEqual(moves, []);
  handle.fit();
  assert.deepEqual(moves, [{ action: 'fit' }]);
});

test('a canvas that detaches gets no more moves, and the next one attached gets them', todo, () => {
  const handle = cameraHandle();
  const moves = [];
  const detach = handle.attach((move) => moves.push(move));
  detach();
  handle.zoomIn();
  const next = [];
  handle.attach((move) => next.push(move));
  handle.zoomOut();
  assert.deepEqual(moves, []);
  assert.deepEqual(next, [{ action: 'zoom-out' }]);
});

test('an older canvas detaching after a newer one attached leaves the newer one attached', todo, () => {
  const handle = cameraHandle();
  const older = [];
  const detachOlder = handle.attach((move) => older.push(move));
  const newer = [];
  handle.attach((move) => newer.push(move));
  detachOlder();
  handle.fit();
  assert.deepEqual(older, []);
  assert.deepEqual(newer, [{ action: 'fit' }]);
});
