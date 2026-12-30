/*
 * The headers the hosted app is served with (config/vite/headers.ts), written into the build for
 * Cloudflare. They must let the app's own start-up script and its Supabase project through, and
 * nothing else. The smoke tests run on a build served with them.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const text = async (html, supabaseUrl) =>
  (await import('../../../config/vite/headers.ts')).responseHeaders(html, supabaseUrl);

// One directive of the policy, as the list of what it allows.
function allowed(headers, directive) {
  const policy = /^ {2}Content-Security-Policy: (.*)$/m.exec(headers)[1].split('; ');
  return policy
    .map((rule) => rule.split(' '))
    .find(([name]) => name === directive)
    ?.slice(1);
}

const sha256 = (script) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`;

test('every address gets the headers', async () => {
  const headers = await text('<script>a()</script>', '');
  assert.match(headers, /^\/\*\n( {2}[\w-]+: .+\n)+$/);
  assert.match(headers, /^ {2}X-Content-Type-Options: nosniff$/m);
});

test("the page's own start-up script runs, and no other inline script does", async () => {
  const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
  assert.deepEqual(allowed(await text(html, ''), 'script-src'), ["'self'", sha256(script)]);
  assert.deepEqual(
    allowed(await text('<script>a()</script><script type="module" src="/b.js"></script>', ''), 'script-src'),
    ["'self'", sha256('a()')],
  );
});

test('the app may ask its own Supabase project and no other host', async () => {
  assert.deepEqual(allowed(await text('', 'https://abc.supabase.co/'), 'connect-src'), [
    "'self'",
    'https://abc.supabase.co',
  ]);
  assert.deepEqual(allowed(await text('', undefined), 'connect-src'), ["'self'"]);
});

test('no other site can show the app inside its own page', async () => {
  assert.deepEqual(allowed(await text('', ''), 'frame-ancestors'), ["'none'"]);
});
