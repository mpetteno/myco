import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { functionRow } from '../../support/fixtures/function-rows.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/support/modules/history.ts', 'history-repository');
after(cleanupModules);
const document = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] };
const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const row = {
  id: 'event-a',
  garden_id: 'garden-a',
  record_order: 1,
  record_date: '2026-02-10',
  kind: 'layout',
  bed_id: null,
  title: 'First layout',
  notes: '',
  recorded_at: '2026-02-11T10:00:00Z',
  actor_id: 'owner-a',
  version: 1,
  updated_at: '2026-02-11T10:00:00Z',
  scene: document,
};

test("suggestion snapshots are bulk-paginated, ordered chronologically and use each record's scene", async () => {
  const { requests } = fakeSupabase(({ url }) => {
    if (url.pathname.endsWith('gardens')) return { data: [{ id: 'garden-a' }] };
    return {
      data:
        url.searchParams.get('record_order') === 'gt.0'
          ? Array.from({ length: 1000 }, (_, i) => ({
              ...row,
              id: `event-${i}`,
              record_order: i + 1,
              scene: { ...document, name: `Frozen ${i}` },
            }))
          : [
              {
                ...row,
                id: 'backdated',
                record_order: 1001,
                record_date: '2026-01-01',
                kind: 'bed',
                bed_id: 'bed-a',
                scene: { ...document, name: 'Backdated' },
              },
            ],
    };
  });
  const result = await repository.loadRecords('garden-a');
  assert.equal(result.length, 1001);
  assert.equal(result[0].scene.name, 'Backdated');
  assert.equal(result[0].kind, 'bed');
  assert.equal(result[0].bedId, 'bed-a');
  assert.equal(result.at(-1).scene.name, 'Frozen 999');
  assert.equal(requests.length, 3, 'one authorization read plus bulk pages, no request per record');
  const pages = requests.filter(({ url }) => !url.pathname.endsWith('gardens'));
  assert.deepEqual(
    pages.map(({ url }) => url.searchParams.get('record_order')),
    ['gt.0', 'gt.1000'],
  );
  for (const request of pages) {
    assert.equal(request.method, 'GET');
    assert.ok(request.url.pathname.endsWith('garden_records'));
    assert.equal(request.url.searchParams.get('garden_id'), 'eq.garden-a');
    assert.equal(request.url.searchParams.get('deleted_at'), 'is.null');
  }
});

test('suggestion history rejects revoked access and partial page failures', async () => {
  fakeSupabase(() => ({ data: [] }));
  await assert.rejects(repository.loadRecords('garden-a'), /access|available/);
  const { requests } = fakeSupabase(({ url }) =>
    url.pathname.endsWith('gardens') ? { data: [{ id: 'garden-a' }] } : { data: { code: '42501' }, status: 403 },
  );
  await assert.rejects(repository.loadRecords('garden-a'), /access|available/);
  assert.equal(requests.length, 2);
});

test('the check of a garden’s access and the read of its records leave together', async () => {
  let answer;
  const checked = new Promise((resolve) => {
    answer = () => resolve({ data: [{ id: 'garden-a' }] });
  });
  const { requests } = fakeSupabase(({ url }) => (url.pathname.endsWith('gardens') ? checked : { data: [] }));
  const reading = repository.loadRecords('garden-a');
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(requests.map(({ url }) => url.pathname.split('/').at(-1)).sort(), ['garden_records', 'gardens']);
  answer();
  assert.deepEqual(await reading, []);
});

test('loads a scoped snapshot by garden and record id', async () => {
  const { requests } = fakeSupabase(() => ({ data: [row] }));
  const loaded = await repository.loadRecord('garden-a', 'event-a');
  assert.deepEqual(loaded.scene, document);
  assert.equal(requests[0].url.searchParams.get('id'), 'eq.event-a');
});

test('reports missing records and unsupported stored layouts', async () => {
  fakeSupabase(() => ({ data: [] }));
  await assert.rejects(repository.loadRecord('garden-a', 'missing'), /no longer available/);
  fakeSupabase(() => ({ data: [{ ...row, scene: {} }] }));
  await assert.rejects(repository.loadRecord('garden-a', 'event-a'), /unsupported or invalid layout/);
});

test('a record that is not there is gone, and a row without one of its columns fails by that name', async () => {
  fakeSupabase(() => ({ data: [] }));
  await assert.rejects(repository.loadRecord('garden-a', 'missing'), {
    kind: 'gone',
    messageKey: 'error.accessRemoved',
  });
  const { recorded_at: _, ...partial } = row;
  fakeSupabase(() => ({ data: [partial] }));
  await assert.rejects(repository.loadRecord('garden-a', 'event-a'), { kind: 'unknown', message: /recorded_at/ });
});

test('a bed record loads its own scene in one read', async () => {
  const displayed = { ...document, name: 'Frozen actual garden' };
  const { requests } = fakeSupabase(() => ({
    data: [{ ...row, kind: 'bed', bed_id: 'bed-a', version: 3, scene: displayed }],
  }));
  const record = await repository.loadRecord('garden-a', 'event-a');
  assert.deepEqual(record.scene, displayed);
  assert.equal(record.version, 3);
  assert.equal(requests.length, 1);
});

test('historical writes send an explicit document, revision, scope and retry identity without updating the live garden', async () => {
  const { requests } = fakeSupabase(() => ({ data: functionRow('garden_records', { ...row, version: 2 }) }));
  const record = { id: 'event-a', version: 1, kind: 'layout', date: '2026-02-10', title: 'Old', notes: '' };
  const details = { date: '2026-01-10', title: ' Correction ', notes: ' Note ' };
  await repository.saveRecord('garden-a', record, { scene: document, details }, 'retry-a');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_garden_record');
  assert.deepEqual(requests[0].body, {
    p_garden_id: 'garden-a',
    p_record_id: 'event-a',
    p_record_version: 1,
    p_request_id: 'retry-a',
    p_record_date: '2026-01-10',
    p_time_zone: browserZone,
    p_title: 'Correction',
    p_notes: 'Note',
    p_document: document,
    p_kind: 'layout',
    p_bed_id: null,
  });
  await assert.rejects(
    repository.saveRecord(
      'garden-a',
      record,
      { scene: { ...document, dimensions: { widthCm: 0, lengthCm: 300 } }, details },
      'retry-b',
    ),
    /dimensions/,
  );
  assert.equal(requests.length, 1);
});

// The layout a person saw when they renamed a bed.
const seenLayout = { id: 'event-a', gardenId: 'garden-a', version: 1 };

test('a bed is renamed on the record the person saw', async () => {
  const { requests } = fakeSupabase(() => ({ data: functionRow('garden_records', { ...row, version: 2 }) }));
  const renamed = await repository.renameBed(seenLayout, { bedId: 'bed-a', name: 'Salad bed' }, 'rename-a');
  assert.equal(renamed.version, 2);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/rename_garden_bed');
  assert.deepEqual(requests[0].body, {
    p_garden_id: 'garden-a',
    p_bed_id: 'bed-a',
    p_seen_record_id: 'event-a',
    p_seen_record_version: 1,
    p_request_id: 'rename-a',
    p_name: 'Salad bed',
  });
});

test('an old page that renames a bed is told to reload', async () => {
  fakeSupabase(() => ({ data: { code: '40001' }, status: 409 }));
  await assert.rejects(
    repository.renameBed(seenLayout, { bedId: 'bed-a', name: 'Salad bed' }, 'rename-a'),
    /Someone changed this\. Reload and try again\./,
  );
});

test('history queries exclude deleted entries and deletion sends only the selected revision and retry identity', async () => {
  const { requests } = fakeSupabase(({ url }) => ({
    data: url.pathname.endsWith('gardens') ? [{ id: 'garden-a' }] : url.pathname.includes('/rpc/') ? null : [row],
  }));
  await repository.loadRecord('garden-a', 'event-a');
  for (const request of requests.filter((item) => item.url.pathname.endsWith('garden_records'))) {
    assert.equal(request.url.searchParams.get('deleted_at'), 'is.null');
  }
  const turn = { positions: ['0:0:0'], title: 'Turn 1', workItems: [] };
  await repository.splitPlanting({ id: 'activity-a', gardenId: 'garden-a', version: 2 }, turn, 'split-a');
  assert.equal(requests.at(-1).url.pathname, '/rest/v1/rpc/split_garden_planting');
  assert.deepEqual(requests.at(-1).body, {
    p_garden_id: 'garden-a',
    p_activity_id: 'activity-a',
    p_expected_version: 2,
    p_request_id: 'split-a',
    p_positions: ['0:0:0'],
    p_title: 'Turn 1',
    p_work_items: [],
  });
  await repository.undoActivity({ id: 'activity-a', gardenId: 'garden-a', version: 2 }, 'undo-a');
  assert.equal(requests.at(-1).url.pathname, '/rest/v1/rpc/undo_garden_activity');
  assert.deepEqual(requests.at(-1).body, {
    p_garden_id: 'garden-a',
    p_activity_id: 'activity-a',
    p_expected_version: 2,
    p_request_id: 'undo-a',
  });
  await repository.deleteActivity({ id: 'activity-a', gardenId: 'garden-a', version: 2 });
  assert.equal(requests.at(-1).url.pathname, '/rest/v1/rpc/delete_garden_activity');
  assert.deepEqual(requests.at(-1).body, {
    p_garden_id: 'garden-a',
    p_activity_id: 'activity-a',
    p_expected_version: 2,
  });
  await repository.deleteRecord('garden-a', 'event-a', 3, 'delete-a');
  assert.equal(requests.at(-1).url.pathname, '/rest/v1/rpc/delete_garden_record');
  assert.deepEqual(requests.at(-1).body, {
    p_garden_id: 'garden-a',
    p_record_id: 'event-a',
    p_record_version: 3,
    p_request_id: 'delete-a',
  });
  fakeSupabase(() => ({ data: { code: '40001' }, status: 409 }));
  await assert.rejects(
    repository.deleteRecord('garden-a', 'event-a', 3, 'delete-a'),
    /Someone changed this\. Reload and try again\./,
  );
  fakeSupabase(() => ({ data: [{ ...row, deleted_at: '2026-01-01T00:00:00Z' }] }));
  await assert.rejects(repository.loadRecord('garden-a', 'event-a'), /no longer available/);
});

test('drafts are listed in pages with their creator labels and closed state', async () => {
  const draftRow = {
    id: 'draft-a',
    garden_id: 'garden-a',
    created_by: 'owner-a',
    title: 'Spring',
    version: 2,
    created_at: '2026-03-01',
    updated_at: '2026-03-09',
    closed_at: null,
  };
  const { requests } = fakeSupabase(({ url }) => {
    if (url.pathname.endsWith('list_garden_draft_creators'))
      return { data: [functionRow('list_garden_draft_creators', { user_id: 'owner-a', display_label: 'Owner' })] };
    if (url.searchParams.has('id')) return { data: [{ ...draftRow, document, missed_areas: [] }] };
    return {
      data:
        url.searchParams.get('offset') === '0'
          ? Array.from({ length: 1000 }, (_, index) => ({ ...draftRow, id: `draft-${index}` }))
          : [{ ...draftRow, closed_at: '2026-03-10' }],
    };
  });
  const drafts = await repository.listDrafts('garden-a');
  assert.equal(drafts.length, 1001);
  assert.equal(drafts.at(-1).creatorLabel, 'Owner');
  assert.equal(drafts[0].closedAt, undefined);
  assert.equal(drafts.at(-1).closedAt, '2026-03-10');
  assert.deepEqual((await repository.loadDraft('draft-a')).document, document);
  const draftReads = requests.filter(({ url }) => url.pathname.endsWith('garden_drafts'));
  assert.equal(draftReads.length, 3, 'two list pages and one draft, with no fallback reads');
  assert.ok(draftReads.every(({ url }) => url.searchParams.get('select').includes('closed_at')));

  const { requests: denied } = fakeSupabase(({ url }) =>
    url.pathname.includes('/rpc/') ? { data: [] } : { data: { code: '42501' }, status: 403 },
  );
  await assert.rejects(repository.listDrafts('garden-a'), /access to the garden was removed/);
  assert.equal(denied.filter(({ url }) => url.pathname.endsWith('garden_drafts')).length, 1);
});

test('a refused activity request shows the message for its code, and only a changed row is a conflict', () => {
  const refused = (code) => repository.toDataError({ code }, repository.activityTexts);
  const stale = refused('40001');
  const unchosen = refused('P4525');
  const unknown = refused('XX000');

  assert.equal(stale.messageKey, 'error.conflict');
  assert.equal(stale.kind, 'conflict');
  assert.equal(unchosen.messageKey, 'activity.invalidTransplantPositions');
  assert.notEqual(unchosen.kind, 'conflict');
  assert.equal(unknown.messageKey, 'error.unknown');
  assert.equal(refused(null).messageKey, 'error.offline');
});

test('the creator labels are asked for beside the draft pages, and a failed labels request still lists the drafts', async () => {
  const draftRow = {
    id: 'draft-a',
    garden_id: 'garden-a',
    created_by: 'editor-b',
    title: 'Spring',
    version: 2,
    created_at: '2026-03-01',
    updated_at: '2026-03-09',
    closed_at: null,
  };
  const { requests } = fakeSupabase(({ url }) =>
    url.pathname.endsWith('list_garden_draft_creators')
      ? { data: { code: '57014', message: 'timeout' }, status: 500 }
      : { data: [draftRow] },
  );
  const drafts = await repository.listDrafts('garden-a');
  assert.ok(requests[0].url.pathname.endsWith('list_garden_draft_creators'), 'the labels request goes out first');
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].creatorLabel, undefined);
  assert.equal(drafts[0].creatorLabelMissing, true);
  assert.equal(drafts[0].creatorLeft, undefined, 'with no labels, nobody is known to have left');
});

test('a draft whose creator is not among the listed creators is marked as by someone who left', async () => {
  const draftRow = {
    garden_id: 'garden-a',
    title: 'Spring',
    version: 1,
    created_at: '2026-03-01',
    updated_at: '2026-03-01',
    closed_at: null,
  };
  fakeSupabase(({ url }) =>
    url.pathname.endsWith('list_garden_draft_creators')
      ? {
          data: [
            functionRow('list_garden_draft_creators', { user_id: 'owner-a', display_label: 'owner@example.test' }),
          ],
        }
      : {
          data: [
            { ...draftRow, id: 'draft-a', created_by: 'owner-a' },
            { ...draftRow, id: 'draft-b', created_by: 'editor-b' },
          ],
        },
  );
  const [own, left] = await repository.listDrafts('garden-a');
  assert.equal(own.creatorLabel, 'owner@example.test');
  assert.equal(own.creatorLeft, undefined);
  assert.equal(left.creatorLabel, undefined);
  assert.equal(left.creatorLeft, true);
});

test("a record correction sends the browser's time zone", async () => {
  const { requests } = fakeSupabase(() => ({ data: functionRow('garden_records', { ...row, version: 2 }) }));
  const record = { id: 'event-a', version: 1, kind: 'layout' };
  const details = { date: '2026-01-10', title: 'Correction', notes: '' };
  await repository.saveRecord('garden-a', record, { scene: document, details }, 'retry-a');
  assert.equal(requests[0].body.p_time_zone, browserZone);
});
