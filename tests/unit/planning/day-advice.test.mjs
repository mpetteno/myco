/*
 * The legend of the advised days names only what the calendar can draw.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { adviceLegend } = await loadModule('src/features/planning/utils/dayAdvice.ts', 'day-advice');
after(cleanupModules);

const season = { start: '2027-04-01', end: '2027-06-30' };

const tones = (recommended) =>
  adviceLegend({ regional: season, recommended, suggestedDay: recommended[0]?.start, crops: [] }, (key) => key).map(
    (entry) => entry.tone,
  );

test(
  'the regional window is in the legend only when a day of it is not a possible one',
  { todo: 'red: the legend lists the regional window when every day of it is possible' },
  () => {
    assert.deepEqual(tones([season]), ['possible', 'suggested']);
    assert.deepEqual(tones([{ start: '2027-04-10', end: '2027-06-30' }]), ['possible', 'suggested', 'regional']);
    assert.deepEqual(tones([]), ['regional']);
  },
);
