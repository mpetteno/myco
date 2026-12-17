/*
 * Where the browser reaches Supabase. A built app asks the configured address. Under the dev
 * server it asks the page's own host, and the dev server passes Supabase's paths on to the
 * configured address: a phone on the same network signs in through the computer that serves
 * the page, where 127.0.0.1 would name the phone itself.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

// Loaded by the first test that needs it.
let loaded;
const address = () => (loaded ??= loadModule('src/shared/supabase/address.ts', 'supabase-address'));
const proxy = async () => (await import('../../../config/vite/supabase.ts')).supabaseProxy;
after(cleanupModules);

const local = 'http://127.0.0.1:54321';
const page = 'http://192.168.50.164:5173/';
const host = 'http://192.168.50.164:5173';

test('a built app asks the configured address', async () => {
  const { supabaseAddress } = await address();
  assert.equal(supabaseAddress(` ${local}/ `, { development: false, page }), local);
});

test('under the dev server the app asks the page it came from', async () => {
  const { supabaseAddress } = await address();
  assert.equal(supabaseAddress(local, { development: true, page }), host);
});

test('without a configured address there is none to ask', async () => {
  const { supabaseAddress } = await address();
  assert.equal(supabaseAddress(undefined, { development: true, page }), '');
  assert.equal(supabaseAddress('  ', { development: false, page }), '');
});

test('the dev server passes Supabase paths on to the configured address', async () => {
  const supabaseProxy = await proxy();
  const passed = supabaseProxy(` ${local}/ `);
  assert.deepEqual(Object.keys(passed).sort(), ['/auth/v1', '/functions/v1', '/rest/v1', '/storage/v1']);
  for (const options of Object.values(passed)) assert.deepEqual(options, { target: local, changeOrigin: true });
});

test('without a configured address the dev server passes nothing on', async () => {
  const supabaseProxy = await proxy();
  assert.deepEqual(supabaseProxy(undefined), {});
  assert.deepEqual(supabaseProxy(''), {});
});
