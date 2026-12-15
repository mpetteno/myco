import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { functionRow } from '../../support/fixtures/function-rows.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/composters/composters-modules.ts', 'composters');

after(cleanupModules);

const reading = (order) => ({
  id: `reading-${order}`,
  reading_order: order,
  percent: 50,
  recorded_at: `2026-05-01T08:${String(order % 60).padStart(2, '0')}:00Z`,
});

const layout = { id: 'record-3', version: 2 };
const details = { date: '2026-05-02', title: 'Composters', notes: '' };

test('a page of fill readings says there are more when a 21st comes back', async () => {
  const { requests } = fakeSupabase([{ data: Array.from({ length: 21 }, (_, index) => reading(30 - index)) }]);
  const page = await repository.loadFillReadings('garden-1', 'bin-1', '2026-05-01');
  assert.equal(page.readings.length, 20);
  assert.equal(page.hasMore, true);
  assert.deepEqual(page.readings[0], { id: 'reading-30', order: 30, percent: 50, recordedAt: '2026-05-01T08:30:00Z' });
  assert.equal(requests[0].url.searchParams.get('recorded_at'), `lt.${repository.endOfInspectionDay('2026-05-01')}`);
});

test('the next page of fill readings starts before the last one shown', async () => {
  const { requests } = fakeSupabase([{ data: [reading(9)] }]);
  const page = await repository.loadFillReadings('garden-1', 'bin-1', '2026-05-01', 10);
  assert.equal(page.hasMore, false);
  assert.equal(requests[0].url.searchParams.get('reading_order'), 'lt.10');
});

test('a fill level names the last reading seen and the recorded layout', async () => {
  const { requests } = fakeSupabase([{ data: functionRow('garden_composter_readings', reading(31)) }]);
  const saved = await repository.recordFillReading(
    { gardenId: 'garden-1', binId: 'bin-1', layout },
    { expected: 'reading-30', requestId: 'request-1', percent: 75, day: '2026-05-01' },
  );
  assert.equal(saved.order, 31);
  assert.equal(requests[0].body.p_expected_reading_id, 'reading-30');
  assert.equal(requests[0].body.p_layout_version, 2);
});

test('composters saved against a changed layout are a conflict', async () => {
  fakeSupabase([{ data: { code: '40001', message: 'Layout changed' }, status: 409 }]);
  await assert.rejects(
    repository.saveActualComposters({ gardenId: 'garden-1', layout }, 'record-4', details, []),
    (error) => error.conflict === true && error.translationKey === 'history.conflict',
  );
});
