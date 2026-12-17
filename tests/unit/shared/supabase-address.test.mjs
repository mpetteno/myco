/*
 * Where the browser reaches Supabase. A built app asks the configured address. Under the dev
 * server it asks the page's own origin, and the dev server passes Supabase's paths on to the
 * configured address: a phone on the same network signs in through the computer that serves
 * the page, where 127.0.0.1 would name the phone itself.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const red = (what) => ({ todo: `red: ${what} (Stage 6)` });

// Loaded by the first test that needs it.
let loaded;
const address = () => (loaded ??= loadModule('src/shared/supabase/address.ts', 'supabase-address'));
const proxy = async () => (await import('../../../vite.supabase.ts')).supabaseProxy;
after(cleanupModules);

const local = 'http://127.0.0.1:54321';
const page = 'http://192.168.50.164:5173';

test('a built app asks the configured address', red('the Supabase address'), async () => {
  const { supabaseAddress } = await address();
  assert.equal(supabaseAddress(` ${local}/ `, { development: false, origin: page }), local);
});

test('under the dev server the app asks the page it came from', red('the Supabase address'), async () => {
  const { supabaseAddress } = await address();
  assert.equal(supabaseAddress(local, { development: true, origin: page }), page);
});

test('without a configured address there is none to ask', red('the Supabase address'), async () => {
  const { supabaseAddress } = await address();
  assert.equal(supabaseAddress(undefined, { development: true, origin: page }), '');
  assert.equal(supabaseAddress('  ', { development: false, origin: page }), '');
});

test(
  'the dev server passes Supabase paths on to the configured address',
  red('the dev-server pass-through'),
  async () => {
    const supabaseProxy = await proxy();
    const passed = supabaseProxy(` ${local}/ `);
    assert.deepEqual(Object.keys(passed).sort(), ['/auth/v1', '/functions/v1', '/rest/v1', '/storage/v1']);
    for (const options of Object.values(passed)) assert.deepEqual(options, { target: local, changeOrigin: true });
  },
);

test('without a configured address the dev server passes nothing on', red('the dev-server pass-through'), async () => {
  const supabaseProxy = await proxy();
  assert.deepEqual(supabaseProxy(undefined), {});
  assert.deepEqual(supabaseProxy(''), {});
});
