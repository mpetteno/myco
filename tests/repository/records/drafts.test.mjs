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

test('a draft names the areas of earlier drafts that found no room in it', async () => {
  const area = { id: 'area-1', name: 'Lettuce', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 60 };
  const missed = { draftId: 'draft-0', title: 'Winter plan', bedId: 'bed-1', area };
  const { requests } = fakeSupabase([{ data: row({ missed_areas: [missed] }) }]);
  const loaded = await repository.loadDraft('draft-1');
  assert.deepEqual(loaded.missedAreas, [missed]);
  assert.match(decodeURIComponent(String(requests[0].url)), /missed_areas/);
});

test('a draft names what was recorded in the garden and found no room in it, and refuses any other shape', async () => {
  const area = { id: 'area-1', name: 'Lettuce', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 60 };
  const missed = [
    { recorded: true, kind: 'area', bedId: 'bed-1', area },
    { recorded: true, kind: 'bed', name: 'North bed' },
    { recorded: true, kind: 'composter', name: 'Big bin' },
    { recorded: true, kind: 'garden' },
  ];
  fakeSupabase([{ data: row({ missed_areas: missed }) }]);
  assert.deepEqual((await repository.loadDraft('draft-1')).missedAreas, missed);
  fakeSupabase([{ data: row({ missed_areas: [{ recorded: true, kind: 'bed' }] }) }]);
  await assert.rejects(repository.loadDraft('draft-1'));
});

test('removing a draft sends the version that was loaded, and whether its planned work goes too', async () => {
  const { requests } = fakeSupabase([{ data: null }, { data: null }]);
  await repository.deleteDraft(summary, true);
  await repository.deleteDraft(summary, false);
  const sent = { p_garden_id: 'garden-1', p_draft_id: 'draft-1', p_expected_version: 3 };
  assert.deepEqual(
    requests.map(({ body }) => body),
    [
      { ...sent, p_with_planned: true },
      { ...sent, p_with_planned: false },
    ],
  );
});

test('removing a draft that changed is a conflict', async () => {
  fakeSupabase([{ data: { code: '40001', message: 'Draft changed' }, status: 409 }]);
  await assert.rejects(repository.deleteDraft(summary, false), (error) => error.kind === 'conflict');
});

test('closing a draft returns it closed', async () => {
  fakeSupabase([{ data: row({ closed_at: '2026-03-03T08:00:00Z' }) }]);
  const closed = await repository.setDraftClosed(summary, true);
  assert.equal(closed.closedAt, '2026-03-03T08:00:00Z');
});

test('a draft whose title or version has another type is refused as unreadable', async () => {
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

test("the turns of a garden's drafts are asked for the garden and come back by area", async () => {
  const turns = { 'area-1': { turns: 3, intervalDays: 10, turned: true }, 'area-2': { turns: 2 } };
  const { requests } = fakeSupabase([{ data: turns }, { data: {} }]);
  assert.deepEqual(await repository.loadGardenTurns('garden-1'), turns);
  assert.match(String(requests[0].url), /\/rpc\/load_garden_turns$/);
  assert.deepEqual(requests[0].body, { p_garden_id: 'garden-1' });
  assert.deepEqual(await repository.loadGardenTurns('garden-1'), {}, 'no area is planted in turns');
});

test('turns of another shape than an area can have are refused as unreadable', async () => {
  for (const wrong of [
    { 'area-1': { turns: 1 } },
    { 'area-1': { turns: 3, every: 10 } },
    { 'area-1': null },
    [],
    null,
  ]) {
    fakeSupabase([{ data: wrong }]);
    await assert.rejects(repository.loadGardenTurns('garden-1'), { kind: 'unknown' }, JSON.stringify(wrong));
  }
});

test('the turns are kept by how the drafts stand: a draft saved, closed, reopened or deleted since is another read', () => {
  const second = { ...summary, id: 'draft-2', version: 1 };
  const keyOf = (...drafts) => repository.gardenTurnsQuery('garden-1', drafts).queryKey;
  const key = keyOf(summary, second);
  assert.deepEqual(key.slice(0, 3), ['garden', 'garden-1', 'turns']);
  assert.deepEqual(keyOf(second, summary), key, 'the order of the list changes nothing');
  assert.deepEqual(keyOf({ ...summary, title: 'Renamed' }, second), key, 'nor does what leaves the draft as it is');
  const closed = { ...summary, closedAt: '2026-03-03T08:00:00Z' };
  const others = [
    keyOf({ ...summary, version: 4 }, second),
    keyOf(closed, second),
    keyOf({ ...closed, closedAt: '2026-03-04T08:00:00Z' }, second),
    keyOf(summary),
    repository.gardenTurnsQuery('garden-2', [summary, second]).queryKey,
  ];
  assert.equal(new Set([key, ...others].map((item) => item.join('|'))).size, others.length + 1);
});

test('a garden without drafts has no turns to read', async () => {
  const { requests } = fakeSupabase([{ data: {} }]);
  assert.equal(typeof repository.gardenTurnsQuery('garden-1', []).queryFn, 'symbol');
  assert.deepEqual(await repository.gardenTurnsQuery('garden-1', [summary]).queryFn(), {});
  assert.equal(requests.length, 1);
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
  const extra = { cutParentId: 'row-0', greenManureSowing: true, proposal: { type: 'care' } };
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
