/*
 * Whether a part that scrolls has more above and below what it shows, which the column of tools
 * beside a drawing says with an arrow at that end.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { scrollRoom } = await loadModule('src/features/canvas/utils/scrollRoom.ts', 'scroll-room');

after(cleanupModules);

// A phone's bed editor: a column of 597 px in 418 px.
const column = (scrollTop) => ({ scrollTop, clientHeight: 418, scrollHeight: 597 });

test('a part that fits has no more above or below', () => {
  assert.deepEqual(scrollRoom({ scrollTop: 0, clientHeight: 600, scrollHeight: 600 }), { above: false, below: false });
});

test('a part too tall for its place has more below at its top, both ways in between, and above at its end', () => {
  assert.deepEqual(scrollRoom(column(0)), { above: false, below: true });
  assert.deepEqual(scrollRoom(column(60)), { above: true, below: true });
  assert.deepEqual(scrollRoom(column(179)), { above: true, below: false });
});

test('less than a pixel from an end counts as the end, as browsers round what they scroll', () => {
  assert.deepEqual(scrollRoom(column(0.4)), { above: false, below: true });
  assert.deepEqual(scrollRoom(column(178.5)), { above: true, below: false });
});
