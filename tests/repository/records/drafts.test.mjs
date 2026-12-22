import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { functionRow } from '../../support/fixtures/function-rows.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/records/drafts-modules.ts', 'drafts');

after(cleanupModules);

const document = { name: 'Kitchen garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] };

const row = (values = {}) =>
  functionRow('garden_drafts', {
    id: 'draft-1',
    garden_id: 'garden-1',
    title: 'Spring plan',
    version: 3,
    created_at: '2026-03-01T08:00:00Z',
    updated_at: '2026-03-02T08:00:00Z',
    created_by: 'owner-1',
    closed_at: null,
    document,
    ...values,
  });

const summary = {
  id: 'draft-1',
  gardenId: 'garden-1',
  title: 'Spring plan',
  version: 3,
  createdAt: '2026-03-01T08:00:00Z',
  updatedAt: '2026-03-02T08:00:00Z',
};

test('a new draft is saved with no expected version and comes back with its document', async () => {
  const { requests } = fakeSupabase([{ data: row({ version: 1 }) }]);
  const saved = await repository.saveDraft(
    'garden-1',
    { id: 'draft-1', currentVersion: undefined, title: 'Spring plan', document },
    'request-1',
  );
  assert.equal(requests[0].body.p_expected_version, null);
  assert.equal(requests[0].body.p_request_id, 'request-1');
  assert.deepEqual(saved.document, document);
  assert.equal(saved.createdBy, 'owner-1');
});

test('a draft the app refuses is not sent', async () => {
  const { requests } = fakeSupabase([]);
  const invalid = { ...document, dimensions: { widthCm: 12, lengthCm: 300 } };
  await assert.rejects(
    repository.saveDraft('garden-1', { id: 'draft-1', currentVersion: 2, title: 'Plan', document: invalid }, 'r'),
    /multiples of 5/,
  );
  assert.equal(requests.length, 0);
});

test('removing a draft sends the version that was loaded', async () => {
  const { requests } = fakeSupabase([{ data: null }]);
  await repository.removeDraft(summary);
  assert.deepEqual(requests[0].body, { p_garden_id: 'garden-1', p_draft_id: 'draft-1', p_expected_version: 3 });
});

test('removing a draft that changed is a conflict', async () => {
  fakeSupabase([{ data: { code: '40001', message: 'Draft changed' }, status: 409 }]);
  await assert.rejects(repository.removeDraft(summary), (error) => error.kind === 'conflict');
});

test('closing a draft returns it closed', async () => {
  fakeSupabase([{ data: row({ closed_at: '2026-03-03T08:00:00Z' }) }]);
  const closed = await repository.setDraftClosed(summary, true);
  assert.equal(closed.closedAt, '2026-03-03T08:00:00Z');
});

const draftColumns = { todo: "red: a draft's own columns are read by column (Stage 6ze)" };

test('a draft whose title or version has another type is refused as unreadable', draftColumns, async () => {
  fakeSupabase([{ data: row({ title: null }) }]);
  await assert.rejects(repository.setDraftClosed(summary, true), { kind: 'unknown', message: /title/ });
  fakeSupabase([{ data: [{ activities: kept, version: '4' }] }]);
  await assert.rejects(repository.loadDraftActivities('draft-1'), { kind: 'unknown', message: /version/ });
});

test('a draft with an empty name is refused with a message key, not English text alone', async () => {
  const { requests } = fakeSupabase([]);
  await assert.rejects(
    repository.saveDraft('garden-1', { id: 'draft-1', title: 'Plan', document: { ...document, name: ' ' } }, 'r'),
    { messageKey: 'editor.gardenNameInvalid' },
  );
  assert.equal(requests.length, 0);
});

test('closing a draft sends the version that was loaded', async () => {
  const { requests } = fakeSupabase([{ data: row({ closed_at: '2026-03-03T08:00:00Z' }) }]);
  await repository.setDraftClosed(summary, true);
  assert.deepEqual(requests[0].body, {
    p_garden_id: 'garden-1',
    p_draft_id: 'draft-1',
    p_expected_version: 3,
    p_closed: true,
  });
});

const plannerRow = {
  id: 'row-1',
  activityType: 'care',
  bedId: 'bed-a',
  plannedDate: '',
  title: 'Water',
  notes: '',
  workItems: [
    { id: 'one', text: 'Water the beans', done: false },
    { id: 'two', text: '  ', done: false },
  ],
};

const manureRow = {
  id: 'row-2',
  activityType: 'planting',
  bedId: 'bed-a',
  areaId: 'area-a',
  plannedDate: '2026-09-20',
  title: 'Sow green manure',
  notes: '',
  greenManureDraft: {
    profile: 'autumn',
    cutDate: '',
    cutDetails: { title: 'Cut', notes: '', workItems: [{ id: 'three', text: '', done: false }] },
  },
};

// The rows as the list keeps them: no empty checklist item, and only the fields of a saved row.
const kept = [
  { ...plannerRow, workItems: [plannerRow.workItems[0]] },
  {
    ...manureRow,
    greenManureDraft: { ...manureRow.greenManureDraft, cutDetails: { title: 'Cut', notes: '', workItems: [] } },
  },
];

test('a draft with no saved planner rows has an empty list and no version', async () => {
  const { requests } = fakeSupabase([{ data: [] }]);
  assert.deepEqual(await repository.loadDraftActivities('draft-1'), { version: undefined, rows: [] });
  assert.equal(requests[0].url.pathname, '/rest/v1/garden_draft_activities');
  assert.equal(requests[0].url.searchParams.get('draft_id'), 'eq.draft-1');
});

test('saved planner rows load with the version of their list', async () => {
  fakeSupabase([{ data: [{ activities: kept, version: 4 }] }]);
  assert.deepEqual(await repository.loadDraftActivities('draft-1'), { version: 4, rows: kept });
});

test('planner rows are saved whole for the draft version shown, without empty checklist items', async () => {
  const { requests } = fakeSupabase([
    { data: functionRow('garden_draft_activities', { draft_id: 'draft-1', activities: kept, version: 1 }) },
  ]);
  const extra = { cutParentId: 'row-0', greenManureSowing: true, suggestion: { type: 'care' } };
  const saved = await repository.saveDraftActivities(summary, undefined, [{ ...plannerRow, ...extra }, manureRow], 'r');
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_garden_draft_activities');
  assert.deepEqual(requests[0].body, {
    p_garden_id: 'garden-1',
    p_draft_id: 'draft-1',
    p_draft_version: 3,
    p_expected_version: null,
    p_request_id: 'r',
    p_activities: kept,
  });
  assert.deepEqual(saved, { version: 1, rows: kept });
});

test('a planner list someone changed since it was loaded is a conflict', async () => {
  const { requests } = fakeSupabase([{ data: { code: '40001', message: 'Planner rows changed' }, status: 409 }]);
  await assert.rejects(repository.saveDraftActivities(summary, 2, kept, 'r'), (error) => error.kind === 'conflict');
  assert.equal(requests[0].body.p_expected_version, 2);
});
