import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { seasonOf } = await loadModule('src/shared/units/seasons.ts', 'seasons');
after(cleanupModules);

test('each season starts on its day', () => {
  for (const [last, first, before, from] of [
    ['2027-03-20', '2027-03-21', 'winter', 'spring'],
    ['2027-06-20', '2027-06-21', 'spring', 'summer'],
    ['2027-09-22', '2027-09-23', 'summer', 'autumn'],
    ['2026-12-20', '2026-12-21', 'autumn', 'winter'],
  ])
    assert.deepEqual([seasonOf(last), seasonOf(first)], [before, from], first);
});

test('winter goes on into the next year', () => {
  assert.deepEqual([seasonOf('2026-12-31'), seasonOf('2027-01-01')], ['winter', 'winter'], '2027-01-01');
});
