/*
 * A real Supabase client whose requests never leave the test, for the repository
 * tests: the repository builds its queries with the real library, and a stand-in
 * `fetch` records each request and answers it.
 */

import assert from 'node:assert/strict';

import { createClient } from '@supabase/supabase-js';

/**
 * Makes the client and hands it to the app through the loader's default stand-in
 * (`globalThis.__mycoAuthClient`). `answer` gives each reply as `{ data, status = 200 }`:
 * a function of the request, or a list of replies used in order, where a request
 * past the end fails the test. A recorded request has `url` (a URL), `method`,
 * `headers`, `accept` (its Accept header) and `body` (parsed JSON, or null).
 */
export function fakeSupabase(answer) {
  const requests = [];
  const reply = Array.isArray(answer) ? () => answer.shift() ?? assert.fail('Unexpected request') : answer;
  const client = createClient('https://fixture.supabase.co', 'sb_publishable_fixture', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // As the app's client: a read that got no answer is not asked again by the library.
    db: { retry: false },
    global: {
      fetch: async (input, init = {}) => {
        const request = {
          url: new URL(input),
          method: init.method ?? 'GET',
          headers: init.headers,
          accept: new Headers(init.headers).get('Accept'),
          body: init.body ? JSON.parse(init.body) : null,
        };
        requests.push(request);
        const { data, status = 200 } = await reply(request);
        return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
      },
    },
  });
  globalThis.__mycoAuthClient = client;
  return { client, requests };
}

/**
 * An answer for `fakeSupabase` that reads `tables` (rows by table name) as the API does: from the
 * request's offset, at most its limit and never more than `maxRows`, 1,000 as in
 * supabase/config.jsonc. A table missing from `tables` answers no rows.
 */
export function cappedTables(tables, maxRows = 1000) {
  return ({ url }) => {
    const rows = tables[url.pathname.split('/').at(-1)] ?? [];
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : Infinity;
    return { data: rows.slice(offset, offset + Math.min(limit, maxRows)) };
  };
}
