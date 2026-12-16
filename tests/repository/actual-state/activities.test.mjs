import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { functionRow } from '../../support/fixtures/function-rows.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/actual-state/activities-modules.ts', 'activities');

after(cleanupModules);

const garden = { id: 'garden-1', name: 'Kitchen garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] };
const source = { garden, draftId: 'draft-1', version: 4 };
const review = { baseId: 'record-7', baseVersion: 2 };

const batch = { cropKey: 'tomato', positions: ['0:0:0', '0:0:1'], source: 'external', seedbedCount: 0 };

const row = (values = {}) =>
  functionRow('garden_activities', {
    id: 'activity-1',
    garden_id: garden.id,
    activity_order: 3,
    bed_id: 'bed-a',
    bed_name: 'Herbs',
    area_id: 'area-a',
    area_number: 1,
    activity_type: 'transplant',
    planned_date: '2026-04-02',
    title: 'Transplant tomatoes',
    notes: '',
    status: 'planned',
    version: 1,
    work_recap: '',
    work_items: [],
    activity_changes: [{ bed: 'bed-a', area: 'area-a', facet: 'transplant-positions', transplantBatch: batch }],
    source_draft_id: 'draft-1',
    source_draft_version: 4,
    ...values,
  });

const planned = (values = {}) => ({
  id: 'activity-1',
  gardenId: garden.id,
  activityType: 'care',
  plannedDate: '2026-04-02',
  title: 'Water',
  notes: '',
  status: 'planned',
  version: 5,
  bedId: 'bed-a',
  ...values,
});

const details = { date: '2026-04-03', notes: 'Done' };

test('scheduling sends the reviewed draft and base, and the browser’s time zone', async () => {
  const { requests } = fakeSupabase([{ data: [row()] }]);
  await repository.scheduleDraftActivities({ source, review }, [{ title: 'Row' }], 'request-1');
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/schedule_garden_activities');
  assert.deepEqual(requests[0].body, {
    p_garden_id: garden.id,
    p_draft_id: 'draft-1',
    p_version: 4,
    p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    p_base_id: 'record-7',
    p_base_version: 2,
    p_request_id: 'request-1',
    p_rows: [{ title: 'Row' }],
  });
});

test('a scheduled transplant comes back with its batch and source draft', async () => {
  fakeSupabase([{ data: [row()] }]);
  const [task] = await repository.scheduleDraftActivities({ source, today: '2026-04-01', review }, [], 'request-1');
  assert.deepEqual(task.transplantBatch, batch);
  assert.equal(task.sourceDraftId, 'draft-1');
  assert.equal(task.plannedSourceVersion, 4);
  assert.equal(task.areaNumber, 1);
});

test('completing seedbed work sends the counts', async () => {
  const { requests } = fakeSupabase([{ data: row({ activity_type: 'seedbed_sowing', status: 'completed' }) }]);
  const actual = [{ actual: 6, lost: 0, discarded: 0 }];
  await repository.completePlan(planned({ activityType: 'seedbed_sowing' }), details, 'request-2', { actual });
  assert.deepEqual(requests[0].body.p_actual, actual);
  assert.equal(requests[0].body.p_expected_version, 5);
});

test('completing other work sends no actual result', async () => {
  const { requests } = fakeSupabase([{ data: row({ activity_type: 'care', status: 'completed' }) }]);
  await repository.completePlan(planned(), details, 'request-2', { actual: [{ actual: 6, lost: 0, discarded: 0 }] });
  assert.equal(requests[0].body.p_actual, null);
});

test('a stale version is a conflict with the timeline message', async () => {
  fakeSupabase([{ data: { code: '40001', message: 'Activity changed; review again' }, status: 409 }]);
  await assert.rejects(repository.completePlan(planned(), details, 'request-2'), (error) => {
    assert.equal(error.conflict, true);
    assert.equal(error.translationKey, 'timeline.conflict');
    return true;
  });
});

test('a failed request reads as a lost connection', async () => {
  fakeSupabase(() => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(repository.completePlan(planned(), details, 'request-2'), (error) => {
    assert.equal(error.conflict, false);
    assert.equal(error.translationKey, 'timeline.connection');
    return true;
  });
});

test('a planned cut is loaded with the day its green manure was sown', async () => {
  const cut = { profile: 'mow', sowingId: 'sowing-1', nextCropDate: '2026-06-01' };
  const { requests } = fakeSupabase([
    { data: row({ activity_type: 'planting', green_manure_cut: cut, activity_changes: [] }) },
    { data: { planned_date: '2026-03-01', completed_date: '2026-03-04' } },
  ]);
  const task = await repository.loadPlannedTask('activity-1');
  assert.equal(task.greenManureSownOn, '2026-03-04');
  assert.equal(requests[1].url.searchParams.get('id'), 'eq.sowing-1');
});

const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

test("completing work sends the browser's time zone", async () => {
  const { requests } = fakeSupabase([{ data: row({ activity_type: 'care', status: 'completed' }) }]);
  await repository.completePlan(planned(), details, 'request-2');
  assert.equal(requests[0].body.p_time_zone, browserZone);
});

test(
  'a review is one request, and says whether its draft version is recorded',
  { todo: 'red: functions return what callers need (Stage 4)' },
  async () => {
    const answer = { base: {}, baseId: 'record-7', baseVersion: 2, proposals: [], related: [], recorded: true };
    const { requests } = fakeSupabase([{ data: { ...answer, transplantReservations: [] } }]);
    const result = await repository.reviewDraftActivities(source);
    assert.equal(requests.length, 1);
    assert.equal(result.recorded, true);
  },
);

test(
  'completing or recording work reads the activity from an answer that also carries its record',
  { todo: 'red: functions return what callers need (Stage 4)' },
  async () => {
    const record = { id: 'record-8', version: 1 };
    fakeSupabase([
      { data: { activity: row({ activity_type: 'care', status: 'completed' }), record: null } },
      { data: { activity: row({ activity_type: 'layout', status: 'completed' }), record } },
    ]);
    const completed = await repository.completePlan(planned(), details, 'request-2');
    assert.equal(completed.id, 'activity-1');
    assert.equal(completed.status, 'completed');
    const recorded = await repository.recordDraftActivity({ source, review }, { row: {}, details }, 'request-3');
    assert.equal(recorded.activityType, 'layout');
    assert.equal(recorded.status, 'completed');
  },
);
