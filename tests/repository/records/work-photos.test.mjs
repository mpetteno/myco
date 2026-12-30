/*
 * What the photos of work ask the backend: the garden's photos read by the work they are of, the
 * upload under the garden's folder, and the photos given to an activity or a record.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/records/work-photos-modules.ts', 'work-photos');

after(cleanupModules);

const pathOf = (request) => request.url.pathname.replace(/^\/(?:rest\/v1|storage\/v1)\//, '');

test('the photos of a garden are kept in order by the activity, the record or the day they are of', async () => {
  const { requests } = fakeSupabase([
    {
      data: [
        { photo_path: 'garden-1/a', activity_id: 'activity-1', record_id: null, photo_order: 2 },
        { photo_path: 'garden-1/b', activity_id: null, record_id: 'record-1', photo_order: 1 },
        { photo_path: 'garden-1/c', activity_id: 'activity-1', record_id: null, photo_order: 1 },
      ],
    },
    {
      data: [
        { photo_path: 'garden-1/d', day: '2026-05-03', bed_id: null, photo_order: 1 },
        { photo_path: 'garden-1/e', day: '2026-05-03', bed_id: 'bed-1', photo_order: 2 },
        { photo_path: 'garden-1/f', day: '2026-05-03', bed_id: 'bed-1', photo_order: 1 },
      ],
    },
  ]);
  assert.deepEqual(await repository.loadWorkPhotos('garden-1'), {
    'activity-1': ['garden-1/c', 'garden-1/a'],
    'record-1': ['garden-1/b'],
    '2026-05-03': ['garden-1/d'],
    '2026-05-03:bed-1': ['garden-1/f', 'garden-1/e'],
  });
  assert.deepEqual(requests.map(pathOf), ['garden_work_photos', 'garden_day_photos']);
  for (const { url } of requests) assert.equal(url.searchParams.get('garden_id'), 'eq.garden-1');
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

test('the photos name their work and the photos the person saw', async () => {
  const { requests } = fakeSupabase(() => ({ data: null }));
  await repository.saveWorkPhotos('garden-1', { kind: 'activity', id: 'work' }, { seen: [], paths: ['garden-1/a'] });
  await repository.saveWorkPhotos('garden-1', { kind: 'record', id: 'work' }, { seen: ['garden-1/a'], paths: [] });
  assert.deepEqual(
    requests.map((request) => request.body),
    [
      {
        p_garden_id: 'garden-1',
        p_activity_id: 'work',
        p_record_id: null,
        p_expected_paths: [],
        p_photo_paths: ['garden-1/a'],
      },
      {
        p_garden_id: 'garden-1',
        p_activity_id: null,
        p_record_id: 'work',
        p_expected_paths: ['garden-1/a'],
        p_photo_paths: [],
      },
    ],
  );
});

test('the photos of a day name the day, and its bed when they are of one', async () => {
  const { requests } = fakeSupabase(() => ({ data: null }));
  const day = { kind: 'day', id: 'any', day: '2026-05-03' };
  await repository.saveWorkPhotos('garden-1', day, { seen: [], paths: ['garden-1/a'] });
  await repository.saveWorkPhotos('garden-1', { ...day, bedId: 'bed-1' }, { seen: ['garden-1/a'], paths: [] });
  assert.deepEqual(requests.map(pathOf), ['rpc/save_garden_day_photos', 'rpc/save_garden_day_photos']);
  assert.deepEqual(
    requests.map((request) => request.body),
    [
      {
        p_garden_id: 'garden-1',
        p_day: '2026-05-03',
        p_bed_id: null,
        p_expected_paths: [],
        p_photo_paths: ['garden-1/a'],
      },
      {
        p_garden_id: 'garden-1',
        p_day: '2026-05-03',
        p_bed_id: 'bed-1',
        p_expected_paths: ['garden-1/a'],
        p_photo_paths: [],
      },
    ],
  );
});

test('refused photos say why', async () => {
  for (const [code, messageKey] of [
    ['40001', 'photo.changedElsewhere'],
    ['P0002', 'photo.workGone'],
    ['P4631', 'photo.expired'],
    ['42501', 'error.accessRemoved'],
  ]) {
    fakeSupabase([{ data: { code, message: 'refused' }, status: 400 }]);
    await assert.rejects(
      repository.saveWorkPhotos('garden-1', { kind: 'record', id: 'work' }, { seen: [], paths: ['garden-1/a'] }),
      { messageKey },
    );
  }
});
