/* Lengths and sizes as a person reads them: centimetres, or metres from 10 m up. */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { formatLength, formatSides, formatSize } = await loadModule('src/shared/units/length.ts', 'length');

after(cleanupModules);

test('a size is in centimetres while both sides are under 10 m', () => {
  assert.equal(formatSize({ widthCm: 80, lengthCm: 120 }, 'en'), '80 × 120 cm');
  assert.equal(formatSize({ widthCm: 80, lengthCm: 995 }, 'it'), '80 × 995 cm');
});

test('a size with a side of 10 m or more is in metres, both sides alike', () => {
  assert.equal(formatSize({ widthCm: 1500, lengthCm: 3000 }, 'en'), '15 × 30 m');
  assert.equal(formatSize({ widthCm: 125, lengthCm: 1000 }, 'en'), '1.25 × 10 m');
  assert.equal(formatSize({ widthCm: 125, lengthCm: 1000 }, 'it'), '1,25 × 10 m');
});

test('a length takes the unit of the longest one shown beside it', () => {
  assert.equal(formatLength(45, 'en'), '45 cm');
  assert.equal(formatLength(12.5, 'it'), '12,5 cm');
  assert.equal(formatLength(1500, 'en'), '15 m');
  assert.equal(formatLength(800, 'en', 1500), '8 m');
  assert.deepEqual(formatSides({ widthCm: 800, lengthCm: 1500 }, 'en'), { width: '8 m', length: '15 m' });
});
