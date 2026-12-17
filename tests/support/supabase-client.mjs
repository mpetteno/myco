/*
 * A real Supabase client whose requests never leave the test, for the repository
 * tests: the repository builds its queries with the real library, and a stand-in
 * `fetch` records each request and answers it.
 */

import assert from 'node:assert/strict';

import { createClient } from '@supabase/supabase-js';

/** The account a client made with `signedIn` is signed in as. */
export const fixtureUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'gardener@example.test',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
  identities: [],
};

// A store that already holds a session of `fixtureUser`, good for an hour, under the key the
// library reads for the fixture project.
function sessionStorage() {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const session = {
    access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: fixtureUser.id, exp: expires })}.test`,
    refresh_token: 'fixture-refresh-token',
    expires_in: 3600,
    expires_at: expires,
    token_type: 'bearer',
    user: fixtureUser,
  };
  const stored = new Map([['sb-fixture-auth-token', JSON.stringify(session)]]);
  return {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => void stored.set(key, value),
    removeItem: (key) => void stored.delete(key),
  };
}

/**
 * Makes the client and hands it to the app through the loader's default stand-in
 * (`globalThis.__mycoAuthClient`). `answer` gives each reply as `{ data, status = 200 }`:
 * a function of the request, or a list of replies used in order, where a request
 * past the end fails the test. A recorded request has `url` (a URL), `method`,
 * `headers`, `accept` (its Accept header) and `body` (parsed JSON, or null).
 * With `signedIn` the client starts with the session of `fixtureUser`.
 */
export function fakeSupabase(answer, { signedIn = false } = {}) {
  const requests = [];
  const reply = Array.isArray(answer) ? () => answer.shift() ?? assert.fail('Unexpected request') : answer;
  const client = createClient('https://fixture.supabase.co', 'sb_publishable_fixture', {
    auth: signedIn
      ? { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storage: sessionStorage() }
      : { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // As the app's client: a read that got no answer is not asked again by the library.
    db: { retry: false },
    global: {
      fetch: async (input, init = {}) => {
        const request = {
          url: new URL(input),
          method: init.method ?? 'GET',
          headers: init.headers,
          accept: new Headers(init.headers).get('Accept'),
          body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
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
