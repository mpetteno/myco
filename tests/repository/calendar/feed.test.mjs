/*
 * The calendar feed's requests to the calendar-sync Edge Function: a refusal is the app's error,
 * in the feed's own words when it says more than the one text of its kind.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/calendar/feed-modules.ts', 'calendar-feed');
after(cleanupModules);

const filters = { statuses: ['planned'], activityTypes: ['harvest'] };

const red = {
  todo: 'red: the feed says it changed since it was loaded, and a garden gone is no longer available (Stage 6)',
};

const refused = (status, kind, messageKey) => async () => {
  const { requests } = fakeSupabase([{ data: null, status }]);
  await assert.rejects(repository.subscriptionRequest('garden-1', 'save', 'feed-1', filters), (error) => {
    assert.equal(error.kind, kind);
    assert.equal(error.messageKey, messageKey);
    return true;
  });
  assert.equal(requests[0].url.pathname, '/functions/v1/calendar-sync');
  assert.deepEqual(requests[0].body, { gardenId: 'garden-1', action: 'save', expectedFeedId: 'feed-1', ...filters });
};

test(
  "a feed changed since it was loaded is refused as a conflict, in the feed's words",
  red,
  refused(409, 'conflict', 'calendarSync.changed'),
);

test(
  'a garden that is gone, or no longer open to the person, is refused as no longer available',
  red,
  refused(403, 'denied', 'error.accessRemoved'),
);

test(
  'a failure with no words of its own says the feed could not be loaded or changed',
  refused(503, 'unknown', 'calendarSync.error'),
);
