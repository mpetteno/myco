/*
 * The notices of a piece of advice come grouped by where a screen shows them: where the advice
 * is for (the region and its calendar), the ground (what grew there and the notes on its
 * rotation) and the rest. No screen sorts them by their message codes.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bounds, input, plan, plant } from '../../support/fixtures/advice.mjs';
import { patternArea } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { suggest } = await loadModule('tests/unit/advice/suggestion-modules.ts', 'notice-groups');

after(cleanupModules);

const codesOf = (notices) => (notices ?? []).map((notice) => notice.code);

// A crop still recorded on the left half of the area.
const growing = {
  ...bounds,
  widthCm: 50,
  crop: plant('old', 'old-family'),
  since: '2025-01-01',
  lastDate: '2025-06-01',
  endedAt: null,
  eventId: 'old',
  order: 1,
};

test(
  'the notices of an area are grouped: where it is, its ground and the rest',
  { todo: 'red: grouped notices (Stage 6)' },
  () => {
    const { notices } = suggest(input({ location: undefined, history: [growing] }));
    assert.deepEqual(codesOf(notices.location), ['suggestions.regionMissing']);
    assert.deepEqual(codesOf(notices.ground?.observations), ['suggestions.historyEvidence']);
    assert.deepEqual(codesOf(notices.ground?.rotation), ['suggestions.partialHistory', 'suggestions.ongoing']);
    assert.deepEqual(codesOf(notices.other), []);
  },
);

test(
  'a missing calendar is a note on where the advice is; a pattern that cannot be laid out, or lacks the crop asked for, is one of the rest',
  { todo: 'red: grouped notices (Stage 6)' },
  () => {
    const mixed = { ...plan(patternArea('alternating', { id: 'area' })), version: 6 };
    const { notices } = suggest(
      input({
        plan: mixed,
        componentId: 'missing',
        location: { countryCode: 'FR', regionCode: 'FR-75', displayName: 'Paris' },
      }),
    );
    assert.deepEqual(codesOf(notices.location), ['suggestions.calendarMissing']);
    assert.deepEqual(codesOf(notices.ground?.observations), []);
    assert.deepEqual(codesOf(notices.ground?.rotation), []);
    assert.deepEqual(codesOf(notices.other), ['suggestions.patternIncomplete', 'suggestions.componentMissing']);
  },
);
