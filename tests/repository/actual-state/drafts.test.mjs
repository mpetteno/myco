import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { functionRow } from '../../support/fixtures/function-rows.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/actual-state/drafts-modules.ts', 'drafts');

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
  await assert.rejects(repository.removeDraft(summary), (error) => error.conflict === true);
});

test('closing a draft sends the time it was last loaded and returns it closed', async () => {
  const { requests } = fakeSupabase([{ data: row({ closed_at: '2026-03-03T08:00:00Z' }) }]);
  const closed = await repository.setDraftClosed(summary, true);
  assert.equal(requests[0].body.p_expected_updated_at, summary.updatedAt);
  assert.equal(requests[0].body.p_closed, true);
  assert.equal(closed.closedAt, '2026-03-03T08:00:00Z');
});

test('a draft with an empty name is refused with a message key, not English text alone', async () => {
  const { requests } = fakeSupabase([]);
  await assert.rejects(
    repository.saveDraft('garden-1', { id: 'draft-1', title: 'Plan', document: { ...document, name: ' ' } }, 'r'),
    { translationKey: 'editor.gardenNameInvalid' },
  );
  assert.equal(requests.length, 0);
});

test(
  'closing a draft sends the version that was loaded',
  { todo: 'red: each error code means one thing (Stage 4)' },
  async () => {
    const { requests } = fakeSupabase([{ data: row({ closed_at: '2026-03-03T08:00:00Z' }) }]);
    await repository.setDraftClosed(summary, true);
    assert.deepEqual(requests[0].body, {
      p_garden_id: 'garden-1',
      p_draft_id: 'draft-1',
      p_expected_version: 3,
      p_closed: true,
    });
  },
);
