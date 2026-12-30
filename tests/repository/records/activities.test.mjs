import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { functionRow } from '../../support/fixtures/function-rows.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/records/activities-modules.ts', 'activities');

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
    p_seen_record_id: 'record-7',
    p_seen_record_version: 2,
    p_request_id: 'request-1',
    p_activities: [{ title: 'Row' }],
  });
});

test('a scheduled transplant comes back with its batch and source draft', async () => {
  fakeSupabase([{ data: [row()] }]);
  const [activity] = await repository.scheduleDraftActivities({ source, today: '2026-04-01', review }, [], 'request-1');
  assert.deepEqual(activity.transplantBatch, batch);
  assert.equal(activity.sourceDraftId, 'draft-1');
  assert.equal(activity.plannedSourceVersion, 4);
  assert.equal(activity.areaNumber, 1);
});

test('completing seedbed work sends the counts', async () => {
  const { requests } = fakeSupabase([
    { data: { activity: row({ activity_type: 'seedbed_sowing', status: 'completed' }), record: null } },
  ]);
  const actual = [{ actual: 6, lost: 0, discarded: 0 }];
  await repository.completeActivity(planned({ activityType: 'seedbed_sowing' }), details, 'request-2', { actual });
  assert.deepEqual(requests[0].body.p_actual, actual);
  assert.equal(requests[0].body.p_expected_version, 5);
});

test('completing other work sends no actual result', async () => {
  const { requests } = fakeSupabase([
    { data: { activity: row({ activity_type: 'care', status: 'completed' }), record: null } },
  ]);
  await repository.completeActivity(planned(), details, 'request-2', {
    actual: [{ actual: 6, lost: 0, discarded: 0 }],
  });
  assert.equal(requests[0].body.p_actual, null);
});

test('completing work sends the materials spread only when they were changed', async () => {
  const lines = [{ id: 'line', kind: 'compost', name: 'Compost', grams: 4000, areaIds: ['area-1'] }];
  const done = { data: { activity: row({ activity_type: 'layout', status: 'completed' }), record: null } };
  const { requests } = fakeSupabase([done, done]);
  await repository.completeActivity(planned({ activityType: 'layout' }), details, 'request-2');
  await repository.completeActivity(planned({ activityType: 'layout' }), details, 'request-3', { amendments: lines });
  assert.deepEqual(
    requests.map((request) => request.body.p_amendments),
    [null, lines],
  );
});

test('correcting what was spread sends the activity’s version and answers its materials', async () => {
  const line = { id: 'line', kind: 'compost', name: 'Compost', grams: 4000 };
  const ground = [{ xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 }];
  const spread = [{ ...line, areas: [{ id: 'area-1', number: 1 }], ground }];
  const { requests } = fakeSupabase([{ data: row({ status: 'completed', completed_amendments: spread }) }]);
  const lines = [{ ...line, areaIds: ['area-1'] }];
  const saved = await repository.saveAmendments(planned(), lines, 'request-2');
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_garden_amendments');
  assert.deepEqual(
    [requests[0].body.p_expected_version, requests[0].body.p_activity_id, requests[0].body.p_amendments],
    [5, planned().id, lines],
  );
  assert.deepEqual(saved.completedAmendments, spread);
});

test('a stale version is a conflict, in the one text of a conflict', async () => {
  fakeSupabase([{ data: { code: '40001', message: 'Activity changed; review again' }, status: 409 }]);
  await assert.rejects(repository.completeActivity(planned(), details, 'request-2'), (error) => {
    assert.equal(error.kind, 'conflict');
    assert.equal(error.messageKey, 'error.conflict');
    return true;
  });
});

test('a failed request reads as a lost connection', async () => {
  fakeSupabase(() => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(repository.completeActivity(planned(), details, 'request-2'), (error) => {
    assert.notEqual(error.kind, 'conflict');
    assert.equal(error.messageKey, 'error.offline');
    return true;
  });
});

test('a planned cut is loaded with the day its green manure was sown', async () => {
  const cut = { profile: 'spring', sowingId: 'sowing-1', nextCropDate: '2026-06-01' };
  const { requests } = fakeSupabase([
    { data: row({ activity_type: 'planting', green_manure_cut: cut, activity_changes: [] }) },
    { data: { planned_date: '2026-03-01', completed_date: '2026-03-04' } },
  ]);
  const activity = await repository.loadActivity('activity-1');
  assert.equal(activity.greenManureSownOn, '2026-03-04');
  assert.equal(requests[1].url.searchParams.get('id'), 'eq.sowing-1');
});

const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

test("completing work sends the browser's time zone", async () => {
  const { requests } = fakeSupabase([
    { data: { activity: row({ activity_type: 'care', status: 'completed' }), record: null } },
  ]);
  await repository.completeActivity(planned(), details, 'request-2');
  assert.equal(requests[0].body.p_time_zone, browserZone);
});

test('a review is one request, and says whether its draft version is recorded', async () => {
  const answer = { base: {}, baseId: 'record-7', baseVersion: 2, proposals: [], related: [], recorded: true };
  const { requests } = fakeSupabase([{ data: { ...answer, transplantReservations: [] } }]);
  const result = await repository.reviewDraftActivities(source);
  assert.equal(requests.length, 1);
  assert.equal(result.recorded, true);
});

test('completing or recording work answers the activity and the record it made, from one call', async () => {
  const record = functionRow('garden_records', { id: 'record-8', garden_id: garden.id, record_date: '2026-04-03' });
  const { requests } = fakeSupabase([
    { data: { activity: row({ activity_type: 'care', status: 'completed' }), record: null } },
    { data: { activity: row({ activity_type: 'layout', status: 'completed' }), record } },
  ]);
  const completed = await repository.completeActivity(planned(), details, 'request-2');
  assert.equal(completed.activity.id, 'activity-1');
  assert.equal(completed.activity.status, 'completed');
  assert.equal(completed.record, null);
  const recorded = await repository.recordDraftActivity({ source, review }, { row: {}, details }, 'request-3');
  assert.equal(recorded.activity.activityType, 'layout');
  assert.equal(recorded.record.id, 'record-8');
  assert.equal(recorded.record.date, '2026-04-03');
  assert.equal(recorded.record.version, 1);
  assert.deepEqual(recorded.record.scene, record.scene);
  assert.equal(requests.length, 2);
});

test('recording several activities sends them in one call, and answers them in order', async () => {
  const done = (id) => row({ id, activity_type: 'care', activity_changes: [], status: 'completed' });
  const { requests } = fakeSupabase([{ data: [done('activity-2'), done('activity-1')] }]);
  const work = [{ title: 'Row' }, { activityId: 'activity-1' }];
  const recorded = await repository.recordDraftActivities(
    { source, review },
    { work, date: '2026-04-03' },
    'request-9',
  );
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/record_garden_activities');
  const { p_work: sent, p_completed_date: day, p_confirmed: confirmed, p_request_id: request } = requests[0].body;
  assert.deepEqual([sent, day, confirmed, request], [work, '2026-04-03', true, 'request-9']);
  assert.deepEqual(
    recorded.map(({ id, status }) => [id, status]),
    [
      ['activity-2', 'completed'],
      ['activity-1', 'completed'],
    ],
  );
});

test('work without a draft sends its garden apart, its day, whether it is done and its photos', async () => {
  const added = { activity_type: 'other', area_id: null, area_number: null, activity_changes: [], title: 'Drip lines' };
  const answer = row({ ...added, source_draft_id: null, source_draft_version: null, status: 'completed' });
  const { requests } = fakeSupabase([{ data: answer }]);
  const work = { bedId: 'bed-a', activityType: 'other', plannedDate: '2026-04-02', title: 'Drip lines', notes: '' };
  const activity = await repository.addActivity(
    { details: { gardenId: garden.id, ...work }, done: true, photoPaths: ['garden-1/photo'] },
    'request-1',
  );
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/add_garden_activity');
  assert.deepEqual(requests[0].body, {
    p_garden_id: garden.id,
    p_request_id: 'request-1',
    p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    p_activity: work,
    p_done: true,
    p_photo_paths: ['garden-1/photo'],
  });
  assert.deepEqual([activity.title, activity.draftActivity, activity.recordsLayout], ['Drip lines', true, false]);
});

test('care for a care rule of the catalogue sends the rule, its crops and its areas, and reads them back', async () => {
  const care = { ruleId: 'rule-1', cropIds: ['tomato'], areaIds: ['area-a', 'area-b'] };
  const added = {
    activity_type: 'care',
    area_id: null,
    area_number: null,
    activity_changes: [],
    title: 'Top dressing',
  };
  const answer = row({ ...added, source_draft_id: null, source_draft_version: null, care });
  const { requests } = fakeSupabase([{ data: answer }]);
  const work = {
    bedId: 'bed-a',
    activityType: 'care',
    plannedDate: '2026-04-02',
    title: 'Top dressing',
    notes: '',
    care,
  };
  const activity = await repository.addActivity(
    { details: { gardenId: garden.id, ...work }, done: false },
    'request-1',
  );
  assert.deepEqual(requests[0].body.p_activity, work);
  assert.deepEqual(activity.care, care);
});

test('an activity with a status the app does not know is refused as unreadable', async () => {
  fakeSupabase([{ data: { activity: row({ status: 'postponed' }), record: null } }]);
  await assert.rejects(repository.completeActivity(planned(), details, 'request-2'), {
    kind: 'unknown',
    message: /status/,
  });
});

test('an activity whose changes are not a list of changes is refused as unreadable', async () => {
  fakeSupabase([
    { data: [row({ activity_changes: [{ facet: 'weather', bed: 'bed-1', area: null, before: null, after: null }] })] },
  ]);
  await assert.rejects(repository.scheduleDraftActivities({ source, review }, [], 'request-1'), {
    kind: 'unknown',
    message: /activity_changes/,
  });
});

test('a completion replayed after its record was deleted answers the work done, without the record', async () => {
  const deleted = functionRow('garden_records', {
    id: 'record-8',
    garden_id: garden.id,
    record_date: '2026-04-03',
    version: 2,
    deleted_at: '2026-04-04T08:00:00Z',
  });
  fakeSupabase([{ data: { activity: row({ activity_type: 'layout', status: 'completed' }), record: deleted } }]);
  const replayed = await repository.completeActivity(planned(), details, 'request-2');
  assert.equal(replayed.activity.status, 'completed');
  assert.equal(replayed.record, null);
});

test('an activity whose seedbed lines have another shape is refused as unreadable', async () => {
  fakeSupabase([
    { data: { activity: row({ activity_type: 'seedbed_sowing', seedbed_lines: [{ planned: 3 }] }), record: null } },
  ]);
  await assert.rejects(repository.completeActivity(planned(), details, 'request-2'), {
    kind: 'unknown',
    message: /seedbed_lines/,
  });
});
