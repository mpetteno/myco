import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/seedbed/seedbed-modules.ts', 'seedbed');

after(cleanupModules);

// The page size of whole-list reads (READ_PAGE_SIZE).
const pageSize = 200;

const event = (order) => ({
  id: `event-${order}`,
  activity_id: `activity-${order}`,
  record_id: null,
  event_order: order,
  event_date: '2026-03-02',
  kind: 'sowing',
  notes: '',
  changes: [],
});

const adjustment = { kind: 'loss', date: '2026-03-05', cropKey: 'tomato', count: 2, title: 'Loss', notes: '' };

test('the seedbed is read page after page from the last event order seen', async () => {
  const first = Array.from({ length: pageSize }, (_, index) => event(index + 1));
  const { requests } = fakeSupabase([{ data: first }, { data: [event(pageSize + 1)] }]);
  const events = await repository.loadRecordedSeedbed('garden-1');
  assert.equal(events.length, pageSize + 1);
  assert.equal(requests[0].url.searchParams.get('event_order'), 'gt.0');
  assert.equal(requests[1].url.searchParams.get('event_order'), `gt.${pageSize}`);
  assert.equal(events[0].layoutEventId, undefined);
});

test('an adjustment that overdraws the seedbed shows the balance message', async () => {
  fakeSupabase([{ data: { code: 'P4501', message: 'Seedbed balance exceeded' }, status: 400 }]);
  await assert.rejects(
    repository.recordSeedbedAdjustment('garden-1', 'request-1', adjustment),
    (error) => error.translationKey === 'seedbed.balanceExceeded' && error.conflict === false,
  );
});

const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

test("a seedbed loss sends the browser's time zone", { todo: 'red: no time zone is sent (Stage 4)' }, async () => {
  const { requests } = fakeSupabase([{ data: { code: 'P4501', message: 'Seedbed balance exceeded' }, status: 400 }]);
  await assert.rejects(repository.recordSeedbedAdjustment('garden-1', 'request-1', adjustment));
  assert.equal(requests[0].body.p_time_zone, browserZone);
});
