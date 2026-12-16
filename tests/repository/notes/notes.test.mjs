import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/notes/notes-modules.ts', 'notes');

after(cleanupModules);

const row = (index, values = {}) => ({
  id: `note-${String(index).padStart(2, '0')}`,
  version: 1,
  target_kind: 'garden',
  target_id: null,
  bed_id: null,
  target_label: null,
  observed_on: '2026-05-01',
  created_at: `2026-05-01T08:${String(index).padStart(2, '0')}:00Z`,
  body: `Note ${index}`,
  category: null,
  photo_path: null,
  ...values,
});

const page = (count) => Array.from({ length: count }, (_, index) => row(count - index));

test('a page of 20 notes says there are more when a 21st comes back', async () => {
  const { requests } = fakeSupabase([{ data: page(21) }]);
  const { notes, hasMore } = await repository.listNotes('garden-1', {});
  assert.equal(notes.length, 20);
  assert.equal(hasMore, true);
  assert.equal(requests[0].url.searchParams.get('limit'), '21');
});

test('a refused read of the notes is the app error, in the words of the notes', async () => {
  fakeSupabase([{ data: { code: '42501', message: 'denied' }, status: 403 }]);
  await assert.rejects(repository.listNotes('garden-1', {}), (error) => {
    assert.equal(error.kind, 'denied');
    assert.equal(repository.noteError(error, 'notes.loadFailed'), 'notes.unavailable');
    return true;
  });
  fakeSupabase(() => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(repository.listNotes('garden-1', {}), (error) => {
    assert.equal(error.kind, 'offline');
    assert.equal(repository.noteError(error, 'notes.loadFailed'), 'notes.loadFailed');
    return true;
  });
});

test('a note about a bed without the id of that bed fails by the column name', async () => {
  fakeSupabase([{ data: [row(1, { target_kind: 'bed', target_id: null, target_label: 'Bed 1' })] }]);
  await assert.rejects(repository.listNotes('garden-1', {}), { kind: 'unknown', message: /target_id/ });
});

test('a page of exactly 20 notes is the last one', async () => {
  fakeSupabase([{ data: page(20) }]);
  assert.equal((await repository.listNotes('garden-1', {})).hasMore, false);
});

test('the second page starts after the last note shown', async () => {
  const { requests } = fakeSupabase([{ data: page(3) }]);
  const before = { id: 'note-04', date: '2026-05-01', createdAt: '2026-05-01T08:04:00Z' };
  const { hasMore } = await repository.listNotes('garden-1', {}, before);
  assert.equal(hasMore, false);
  assert.equal(
    requests[0].url.searchParams.get('or'),
    '(observed_on.lt.2026-05-01,and(observed_on.eq.2026-05-01,created_at.lt.2026-05-01T08:04:00Z),' +
      'and(observed_on.eq.2026-05-01,created_at.eq.2026-05-01T08:04:00Z,id.lt.note-04))',
  );
});

test('the notes of the seedbed include those of its crops', async () => {
  const { requests } = fakeSupabase([{ data: [] }]);
  await repository.listNotes('garden-1', { target: { kind: 'seedbed' } });
  assert.equal(requests[0].url.searchParams.get('target_kind'), 'in.(seedbed,seedbed_crop)');
});

test('an area note comes back with its bed and label', async () => {
  fakeSupabase([
    { data: [row(1, { target_kind: 'area', target_id: 'area-a', bed_id: 'bed-a', target_label: 'Area 1' })] },
  ]);
  const { notes } = await repository.listNotes('garden-1', {});
  assert.deepEqual(notes[0].target, { kind: 'area', id: 'area-a', bedId: 'bed-a', label: 'Area 1' });
});
