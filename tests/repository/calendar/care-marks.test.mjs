/*
 * The care a garden puts aside, as the app asks the database for it: the marks of the gardens
 * read whole, each of its kind; marks set under their own ids and taken back by them; a refusal
 * as the app's error, in the words of this care.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/calendar/care-marks-modules.ts', 'care-marks');
after(cleanupModules);

const row = { id: 'mark-1', garden_id: 'garden-1', mark_order: 1, rule_id: 'rule-1', crop_id: 'tomato' };

const notFollowed = { ...row, kind: 'not_followed', bed_id: null, area_ids: null, day: null };

const skipped = {
  ...row,
  id: 'mark-2',
  mark_order: 2,
  kind: 'skipped',
  bed_id: 'bed-1',
  area_ids: ['a', 'b'],
  day: '2026-06-01',
};

const mark = { id: 'mark-1', ruleId: 'rule-1', cropId: 'tomato' };

test('the marks of the gardens are read in the order they were set, each with what its kind holds', async () => {
  const { requests } = fakeSupabase([{ data: [notFollowed, skipped] }]);
  assert.deepEqual(await repository.loadCareMarks(['garden-1', 'garden-2']), [
    { ...mark, gardenId: 'garden-1', kind: 'not_followed' },
    {
      ...mark,
      id: 'mark-2',
      gardenId: 'garden-1',
      kind: 'skipped',
      bedId: 'bed-1',
      areaIds: ['a', 'b'],
      day: '2026-06-01',
    },
  ]);
  const { searchParams } = requests[0].url;
  assert.equal(requests[0].url.pathname, '/rest/v1/garden_care_marks');
  assert.equal(searchParams.get('garden_id'), 'in.(garden-1,garden-2)');
  assert.deepEqual([searchParams.get('order'), searchParams.get('mark_order')], ['mark_order.asc', 'gt.0']);
  assert.equal(requests.length, 1);
});

test('no garden asks nothing', async () => {
  const { requests } = fakeSupabase([]);
  assert.deepEqual(await repository.loadCareMarks([]), []);
  assert.equal(requests.length, 0);
});

test('a mark of a kind or a shape the app does not know is refused', async () => {
  for (const wrong of [
    { ...notFollowed, kind: 'later' },
    { ...skipped, area_ids: 'a' },
    { ...skipped, day: null },
  ]) {
    fakeSupabase([{ data: [wrong] }]);
    await assert.rejects(repository.loadCareMarks(['garden-1']), { kind: 'unknown' });
  }
});

test('marks are set under their own ids and taken back by them', async () => {
  const marks = [
    { ...mark, kind: 'not_followed' },
    { ...mark, id: 'mark-2', kind: 'skipped', bedId: 'bed-1', areaIds: ['a'], day: '2026-06-01' },
  ];
  const { requests } = fakeSupabase([{ data: null }, { data: null }]);
  await repository.markCare('garden-1', marks);
  await repository.unmarkCare('garden-1', ['mark-1', 'mark-2']);
  assert.deepEqual(
    requests.map((request) => [request.url.pathname, request.body]),
    [
      ['/rest/v1/rpc/mark_garden_care', { p_garden_id: 'garden-1', p_marks: marks }],
      ['/rest/v1/rpc/unmark_garden_care', { p_garden_id: 'garden-1', p_ids: ['mark-1', 'mark-2'] }],
    ],
  );
});

test('more marks than one request takes are set in several, in their order', async () => {
  const marks = Array.from({ length: 1001 }, (_, n) => ({ ...mark, id: `mark-${n}`, kind: 'not_followed' }));
  const { requests } = fakeSupabase([{ data: null }, { data: null }, { data: null }]);
  await repository.markCare('garden-1', marks);
  assert.deepEqual(
    requests.map((request) => request.body.p_marks.length),
    [500, 500, 1],
  );
  assert.deepEqual(
    requests.flatMap((request) => request.body.p_marks),
    marks,
  );
});

// A care put aside that the database refuses with `code`: the failure is of `kind` and says `messageKey`.
async function refusedAs(code, kind, messageKey) {
  fakeSupabase([{ data: { code, message: 'refused' }, status: 400 }]);
  await assert.rejects(repository.markCare('garden-1', [{ ...mark, kind: 'not_followed' }]), (error) => {
    assert.deepEqual([error.kind, error.messageKey], [kind, messageKey]);
    return true;
  });
}

test('a refusal says the care could not be put aside', async () => {
  await refusedAs('22023', 'invalid', 'care.markError');
});

test('a care put aside in a garden no longer open to the person says so', async () => {
  await refusedAs('42501', 'denied', 'error.accessRemoved');
});
