/*
 * The notices of a piece of advice come grouped by where a screen shows them: where the advice
 * is for (the region and its calendar) and the rest. What the ground has had is told on its
 * own. No screen sorts them by their message codes.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bounds, input, plan, cropSnapshot } from '../../support/fixtures/advice.mjs';
import { patternArea } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { suggest } = await loadModule('tests/unit/advice/suggestion-modules.ts', 'notice-groups');

after(cleanupModules);

const codesOf = (notices) => (notices ?? []).map((notice) => notice.code);

// A crop still recorded on the left half of the area.
const growing = {
  ...bounds,
  widthCm: 50,
  crop: cropSnapshot('old', 'old-family'),
  greenManure: false,
  since: '2025-01-01',
  lastDate: '2025-06-01',
  endedAt: null,
  recordId: 'old',
  order: 1,
};

test('the notices of an area are grouped by where a screen shows them', () => {
  const { notices } = suggest(input({ location: undefined, history: [growing] }));
  assert.deepEqual(codesOf(notices.location), ['suggestions.regionMissing']);
  assert.deepEqual(codesOf(notices.other), []);
});

test('what the ground of an area has had is told on its own, without the crop still there', () => {
  const { story } = suggest(input({ location: undefined, history: [growing] }));
  // The crop still there is not part of what was.
  assert.deepEqual(story.before, []);
  assert.equal(story.unknownPercent, 50);
});

test('a missing calendar is a note on where the advice is; a pattern that cannot be laid out, or lacks the crop asked for, is one of the rest', () => {
  const mixed = { ...plan(patternArea('alternating', { id: 'area' })), version: 6 };
  const { notices, story } = suggest(
    input({
      plan: mixed,
      componentId: 'missing',
      location: { countryCode: 'FR', regionCode: 'FR-75', displayName: 'Paris' },
    }),
  );
  assert.deepEqual(codesOf(notices.location), ['suggestions.calendarMissing']);
  assert.deepEqual(codesOf(notices.other), ['suggestions.patternIncomplete', 'suggestions.componentMissing']);
  assert.equal(story, null, 'no ground to tell of without the crop asked for');
});
