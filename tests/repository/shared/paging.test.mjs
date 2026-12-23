/*
 * The two page readers beside readAll in src/shared/supabase/paging.ts. readAllAfter reads a
 * whole list by key: each request asks for the rows after the last one read, so a row added
 * meanwhile is neither skipped nor read twice. readPage reads one page and one row more, to
 * know whether more follow.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

let loaded;
const helpers = () => (loaded ??= loadModule('src/shared/supabase/paging.ts', 'paging'));
after(cleanupModules);

const records = (from, count) =>
  Array.from({ length: count }, (_, index) => ({ id: `record-${from + index}`, record_order: from + index }));

test('a list is read by key: each request asks for the rows after the last one read', async () => {
  const { readAllAfter } = await helpers();
  const { client, requests } = fakeSupabase([{ data: records(1, 200) }, { data: records(201, 5) }]);
  const rows = await readAllAfter('record_order', (after, limit) =>
    client
      .from('garden_records')
      .select('id,record_order')
      .gt('record_order', after)
      .order('record_order')
      .limit(limit),
  );
  assert.equal(rows.length, 205);
  assert.equal(rows.at(-1).id, 'record-205');
  assert.deepEqual(
    requests.map(({ url }) => [url.searchParams.get('record_order'), url.searchParams.get('limit')]),
    [
      ['gt.0', '200'],
      ['gt.200', '200'],
    ],
  );
});

test('a page that is not full ends the read', async () => {
  const { readAllAfter } = await helpers();
  const { client, requests } = fakeSupabase([{ data: records(1, 3) }]);
  const rows = await readAllAfter('record_order', (after, limit) =>
    client
      .from('garden_records')
      .select('id,record_order')
      .gt('record_order', after)
      .order('record_order')
      .limit(limit),
  );
  assert.equal(rows.length, 3);
  assert.equal(requests.length, 1);
});

test('a failed page fails the whole read with the app error', async () => {
  const { readAllAfter } = await helpers();
  const { client } = fakeSupabase([{ data: records(1, 200) }, { data: { code: '42501' }, status: 403 }]);
  await assert.rejects(
    readAllAfter(
      'record_order',
      (after, limit) =>
        client
          .from('garden_records')
          .select('id,record_order')
          .gt('record_order', after)
          .order('record_order')
          .limit(limit),
      { 42501: 'error.accessRemoved' },
    ),
    (error) => error.name === 'DataError' && error.kind === 'denied' && error.messageKey === 'error.accessRemoved',
  );
});

test('a row without its order column fails by that name, not with a second request', async () => {
  const { readAllAfter } = await helpers();
  const { client, requests } = fakeSupabase([{ data: records(1, 200).map(({ id }) => ({ id })) }]);
  await assert.rejects(
    readAllAfter('record_order', (after, limit) =>
      client.from('garden_records').select('id').gt('record_order', after).order('record_order').limit(limit),
    ),
    (error) => error.name === 'DataError' && error.message.includes('record_order'),
  );
  assert.equal(requests.length, 1);
});

test('a page asks for one row more than it shows and says whether more follow', async () => {
  const { readPage } = await helpers();
  const { client, requests } = fakeSupabase([{ data: records(1, 21) }, { data: records(21, 20) }]);
  const read = () =>
    readPage(20, (limit) => client.from('garden_notes').select('id').order('id', { ascending: false }).limit(limit));
  const first = await read();
  assert.equal(first.rows.length, 20);
  assert.equal(first.hasMore, true);
  assert.equal(requests[0].url.searchParams.get('limit'), '21');
  const last = await read();
  assert.equal(last.rows.length, 20);
  assert.equal(last.hasMore, false);
});

test(
  'a page is as long as the API lets an answer be',
  { todo: 'red: lists are read 200 rows at a time (Stage 9)' },
  async () => {
    const { readAllAfter } = await helpers();
    const most = Number(/"max_rows": (\d+)/.exec(readFileSync('supabase/config.jsonc', 'utf8'))[1]);
    const { client, requests } = fakeSupabase([{ data: [] }]);
    await readAllAfter('record_order', (after, limit) =>
      client.from('garden_records').select('id,record_order').gt('record_order', after).limit(limit),
    );
    assert.equal(requests[0].url.searchParams.get('limit'), String(most));
  },
);
