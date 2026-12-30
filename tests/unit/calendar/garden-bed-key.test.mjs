/*
 * The key that names a bed among the beds of several gardens, as the work calendar's bed filter
 * holds it: it is built in one place, and what is built can be read back.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const keys = await loadModule('src/domain/calendar/gardenBedKey.ts', 'garden-bed-key');
after(cleanupModules);

test('a garden and bed key is read back as the garden and the bed it was built from', () => {
  assert.deepEqual(keys.parseGardenBedKey(keys.gardenBedKey('garden-a', 'bed-1')), {
    gardenId: 'garden-a',
    bedId: 'bed-1',
  });
  // The spelling the calendar's filter has always held.
  assert.equal(keys.gardenBedKey('garden-a', 'bed-1'), 'garden-a:bed-1');
});

test('a colon in the id of a bed stays in the bed', () => {
  assert.deepEqual(keys.parseGardenBedKey(keys.gardenBedKey('garden-a', 'bed:1')), {
    gardenId: 'garden-a',
    bedId: 'bed:1',
  });
});

test('a text with no garden or no bed names nothing', () => {
  for (const text of ['', 'garden-a', 'garden-a:', ':bed-1']) assert.equal(keys.parseGardenBedKey(text), null);
});
