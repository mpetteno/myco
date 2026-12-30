/*
 * The cleanup-photos Edge Function, run in Node. Its import of `@supabase/server` is
 * swapped for a stand-in that hands the handler a stand-in admin client, so each test
 * decides what the database and Storage answer and sees what the function asked of them.
 */

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';

const folder = mkdtempSync(join(tmpdir(), 'myco-cleanup-photos-'));
const standIn = join(folder, 'server.mjs');

writeFileSync(
  standIn,
  'export const withSupabase = (options, handler) => Object.assign((request) => handler(request, { supabaseAdmin: globalThis.__cleanupAdmin }), { options });',
);

const source = readFileSync(new URL('../../../supabase/functions/cleanup-photos/index.ts', import.meta.url), 'utf8');

writeFileSync(
  join(folder, 'index.ts'),
  source
    .replace("'@supabase/server'", JSON.stringify(pathToFileURL(standIn).href))
    .replace("import '@supabase/supabase-js';\n", ''),
);

const cleanup = (await import(pathToFileURL(join(folder, 'index.ts')).href)).default;

after(() => {
  delete globalThis.__cleanupAdmin;
  rmSync(folder, { recursive: true, force: true });
});

// An admin client that claims `paths`, records what is removed and acknowledged, and fails removal from `failing`.
function admin(paths, { failing } = {}) {
  const calls = { removed: [], finished: null };
  globalThis.__cleanupAdmin = {
    rpc: async (name, args) => {
      if (name === 'claim_expired_photos') return { data: paths, error: null };
      calls.finished = args.p_paths;
      return { data: null, error: null };
    },
    storage: {
      from: (bucket) => ({
        remove: async (group) => {
          calls.removed.push({ bucket, group });
          return { error: bucket === failing ? { message: 'Storage unavailable' } : null };
        },
      }),
    },
  };
  return calls;
}

const post = () =>
  cleanup.fetch(new Request('https://fixture.supabase.co/functions/v1/cleanup-photos', { method: 'POST' }));

test('only a caller with the secret key reaches the cleanup', () => {
  assert.deepEqual(cleanup.fetch.options, { auth: 'secret' });
});

test('claimed photos are removed from the bucket their path names, then acknowledged', async () => {
  const paths = ['garden-1/a.webp', 'catalogue/b.webp', 'garden-1/c.webp'];
  const calls = admin(paths);
  const response = await post();
  assert.deepEqual(await response.json(), { removed: 3 });
  assert.deepEqual(calls.removed, [
    { bucket: 'garden-note-images', group: ['garden-1/a.webp', 'garden-1/c.webp'] },
    { bucket: 'catalogue-images', group: ['catalogue/b.webp'] },
  ]);
  assert.deepEqual(calls.finished, paths);
});

test('photos that could not be removed are not acknowledged', async (t) => {
  t.mock.method(console, 'error', () => {});
  const calls = admin(['garden-1/a.webp'], { failing: 'garden-note-images' });
  assert.equal((await post()).status, 500);
  assert.equal(calls.finished, null);
});

test('a run with nothing to claim removes nothing', async () => {
  const calls = admin([]);
  assert.deepEqual(await (await post()).json(), { removed: 0 });
  assert.deepEqual(calls.removed, []);
});

test('a request other than POST is refused', async () => {
  admin([]);
  const response = await cleanup.fetch(new Request('https://fixture.supabase.co/functions/v1/cleanup-photos'));
  assert.equal(response.status, 405);
});
