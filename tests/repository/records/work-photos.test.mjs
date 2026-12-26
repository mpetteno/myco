/*
 * What the photos of work ask the backend: the garden's photos read by the work they are of, the
 * upload under the garden's folder, and the photo given to an activity or a record.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/records/work-photos-modules.ts', 'work-photos');

after(cleanupModules);

const pathOf = (request) => request.url.pathname.replace(/^\/(?:rest\/v1|storage\/v1)\//, '');

test('the photos of a garden are kept by the activity or the record they are of', async () => {
  const { requests } = fakeSupabase([
    {
      data: [
        { photo_path: 'garden-1/a', activity_id: 'activity-1', record_id: null },
        { photo_path: 'garden-1/b', activity_id: null, record_id: 'record-1' },
      ],
    },
  ]);
  assert.deepEqual(await repository.loadWorkPhotos('garden-1'), {
    'activity-1': 'garden-1/a',
    'record-1': 'garden-1/b',
  });
  assert.equal(requests[0].url.searchParams.get('garden_id'), 'eq.garden-1');
});

test('a photo is staged and then uploaded in the garden’s folder', async () => {
  const { requests } = fakeSupabase((request) => ({
    data: pathOf(request) === 'rpc/stage_note_photo' ? false : { Id: '1', Key: 'key' },
  }));
  const file = new File(['photo'], 'photo.webp', { type: 'image/webp' });
  assert.equal(await repository.uploadWorkPhoto('garden-1', 'photo-1', file), 'garden-1/photo-1');
  assert.deepEqual(requests.map(pathOf), ['rpc/stage_note_photo', 'object/garden-note-images/garden-1/photo-1']);
  assert.deepEqual(requests[0].body, { p_garden_id: 'garden-1', p_photo_id: 'photo-1' });
});

test('the photo names its work and the photo the person saw', async () => {
  const { requests } = fakeSupabase(() => ({ data: null }));
  await repository.saveWorkPhoto('garden-1', { kind: 'activity', id: 'work' }, { seen: null, path: 'garden-1/a' });
  await repository.saveWorkPhoto('garden-1', { kind: 'record', id: 'work' }, { seen: 'garden-1/a', path: null });
  assert.deepEqual(
    requests.map((request) => request.body),
    [
      {
        p_garden_id: 'garden-1',
        p_activity_id: 'work',
        p_record_id: null,
        p_expected_path: null,
        p_photo_path: 'garden-1/a',
      },
      {
        p_garden_id: 'garden-1',
        p_activity_id: null,
        p_record_id: 'work',
        p_expected_path: 'garden-1/a',
        p_photo_path: null,
      },
    ],
  );
});

test('a refused photo says why', async () => {
  for (const [code, messageKey] of [
    ['40001', 'photo.changedElsewhere'],
    ['P0002', 'photo.workGone'],
    ['P4631', 'photo.expired'],
    ['42501', 'error.accessRemoved'],
  ]) {
    fakeSupabase([{ data: { code, message: 'refused' }, status: 400 }]);
    await assert.rejects(
      repository.saveWorkPhoto('garden-1', { kind: 'record', id: 'work' }, { seen: null, path: 'garden-1/a' }),
      { messageKey },
    );
  }
});
