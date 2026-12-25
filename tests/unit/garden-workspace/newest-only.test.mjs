/*
 * "Newest only", src/features/garden-workspace/utils/newestOnly.ts: of several runs of the same
 * read only the newest one's answer counts, and a save asks whether the runs moved on since it
 * started. The refresh, the following of new work and the read of the day each keep one.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { createNewestOnly } = await loadModule('src/features/garden-workspace/utils/newestOnly.ts', 'newest-only');

after(cleanupModules);

test('a run is the newest until another starts, and an older one never is again', () => {
  const reads = createNewestOnly();
  const first = reads.start();
  assert.equal(first(), true);

  const second = reads.start();
  assert.deepEqual([first(), second()], [false, true]);

  const third = reads.start();
  assert.deepEqual([first(), second(), third()], [false, false, true]);
});

test('dropping the runs leaves none the newest, and the next run is', () => {
  const reads = createNewestOnly();
  const first = reads.start();
  reads.drop();
  assert.equal(first(), false);

  const next = reads.start();
  assert.deepEqual([first(), next()], [false, true]);
});

test('the runs have moved on since a mark once one starts or they are dropped, and not before', () => {
  const reads = createNewestOnly();
  const fresh = reads.mark();
  assert.equal(reads.movedSince(fresh), false);

  const run = reads.start();
  assert.equal(reads.movedSince(fresh), true);
  const running = reads.mark();
  // An answer does not move them: only a start or a drop does.
  assert.equal(run(), true);
  assert.equal(reads.movedSince(running), false);

  reads.drop();
  assert.equal(reads.movedSince(running), true);
  assert.equal(reads.movedSince(reads.mark()), false);
});

test('each count is its own: a refresh does not make a read of the day old', () => {
  const refreshes = createNewestOnly();
  const dayReads = createNewestOnly();
  const day = dayReads.start();
  const mark = dayReads.mark();

  refreshes.start();
  refreshes.drop();

  assert.equal(day(), true);
  assert.equal(dayReads.movedSince(mark), false);
});
