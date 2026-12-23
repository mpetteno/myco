/*
 * The calendar-sync Edge Function, run in Node with a stand-in for Deno's environment and
 * for the network: each route answers as designed. The function reads its environment once,
 * when it is loaded, so each environment gets a fresh import.
 */

import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { importCalendarSigningKey, signCalendarToken } from '../../../supabase/functions/calendar-sync/token.ts';

const functionUrl = new URL('../../../supabase/functions/calendar-sync/index.ts', import.meta.url);
const signingSecret = 'a'.repeat(64);
const feedId = '6b1f6a3e-2c4d-4e5f-8a9b-0c1d2e3f4a5b';
const realFetch = globalThis.fetch;

const environment = {
  SUPABASE_URL: 'https://fixture.supabase.co',
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: 'sb_publishable_fixture' }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_fixture' }),
  CALENDAR_SYNC_SIGNING_KEY: signingSecret,
};

let loads = 0;

// The function as deployed with `values` for its environment; `answer` replies to the database.
async function deployed(values = {}, answer = () => ({ status: 200, body: null })) {
  const env = { ...environment, ...values };
  globalThis.Deno = { env: { get: (name) => env[name] ?? undefined } };
  const requests = [];
  globalThis.fetch = async (input, init = {}) => {
    const request = { url: new URL(input), body: init.body ? JSON.parse(init.body) : null };
    requests.push(request);
    const { status, body } = answer(request);
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
  loads += 1;
  const handler = (await import(`${functionUrl.href}?load=${loads}`)).default;
  return { requests, send: (method, path = '/calendar-sync', init = {}) => handler.fetch(request(method, path, init)) };
}

const request = (method, path, { authorization = 'Bearer session', body } = {}) =>
  new Request(`https://fixture.supabase.co/functions/v1${path}`, {
    method,
    headers: authorization ? { Authorization: authorization } : {},
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const manageBody = { gardenId: 'garden-1', action: 'load' };

const realLog = console.error;

// Runs `work` and gives the lines the function wrote to its log.
async function logged(work) {
  const lines = [];
  console.error = (...parts) => lines.push(parts.join(' '));
  await work();
  return lines;
}

afterEach(() => {
  console.error = realLog;
  delete globalThis.Deno;
  globalThis.fetch = realFetch;
});

test('a preflight request is allowed', async () => {
  const { send } = await deployed();
  assert.equal((await send('OPTIONS')).status, 204);
});

test(
  'a browser remembers the answer to a preflight request for two hours',
  { todo: 'red: no lifetime is sent (Stage 9)' },
  async () => {
    const { send } = await deployed();
    assert.equal((await send('OPTIONS')).headers.get('Access-Control-Max-Age'), '7200');
  },
);

test(
  'an error of the database nobody expects is written to the log, without the garden or the link',
  { todo: 'red: nothing is logged (Stage 9)' },
  async () => {
    const answer = () => ({ status: 500, body: { code: 'XX000', message: 'cache lookup failed' } });
    const { send } = await deployed({}, answer);
    const token = await signCalendarToken(await importCalendarSigningKey(signingSecret), feedId);
    const lines = await logged(async () => {
      await send('POST', '/calendar-sync', { body: manageBody });
      await send('GET', `/calendar-sync/${token}.ics`);
    });
    assert.deepEqual(lines, [
      'load_garden_calendar_subscription failed: XX000 cache lookup failed',
      'read_garden_calendar_feed failed: XX000 cache lookup failed',
    ]);
  },
);

test('a refusal the app can act on is not logged', async () => {
  const { send } = await deployed({}, () => ({ status: 400, body: { code: '40001', message: 'Refused' } }));
  assert.deepEqual(await logged(() => send('POST', '/calendar-sync', { body: manageBody })), []);
});

test('a method the function does not serve is refused', async () => {
  const { send } = await deployed();
  assert.equal((await send('PUT')).status, 405);
});

test('managing a subscription needs a session', async () => {
  const { send, requests } = await deployed();
  assert.equal((await send('POST', '/calendar-sync', { authorization: null, body: manageBody })).status, 401);
  assert.equal(requests.length, 0);
});

test('managing a subscription needs a garden and an action the function knows', async () => {
  const { send, requests } = await deployed();
  assert.equal((await send('POST', '/calendar-sync', { body: { action: 'load' } })).status, 400);
  assert.equal((await send('POST', '/calendar-sync', { body: { ...manageBody, action: 'rename' } })).status, 400);
  assert.equal(requests.length, 0);
});

for (const [action, name, parameters] of [
  [
    'save',
    'save_garden_calendar_subscription',
    ['p_garden_id', 'p_expected_feed_id', 'p_statuses', 'p_activity_types'],
  ],
  ['reset', 'reset_garden_calendar_subscription', ['p_garden_id', 'p_expected_feed_id']],
  ['disable', 'delete_garden_calendar_subscription', ['p_garden_id', 'p_expected_feed_id']],
])
  test(`${action} calls ${name}`, async () => {
    const { send, requests } = await deployed();
    await send('POST', '/calendar-sync', { body: { ...manageBody, action, expectedFeedId: feedId } });
    assert.equal(requests[0].url.pathname, `/rest/v1/rpc/${name}`);
    assert.deepEqual(Object.keys(requests[0].body), parameters);
    assert.equal(requests[0].body.p_expected_feed_id, feedId);
  });

test('a managed subscription comes back with its signed token', async () => {
  const subscription = { feedId, statuses: ['planned'] };
  const { send, requests } = await deployed({}, () => ({ status: 200, body: subscription }));
  const response = await send('POST', '/calendar-sync', { body: manageBody });
  const key = await importCalendarSigningKey(signingSecret);
  assert.deepEqual(await response.json(), { ...subscription, token: await signCalendarToken(key, feedId) });
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/load_garden_calendar_subscription');
  assert.equal(requests[0].body.p_garden_id, 'garden-1');
});

for (const [code, status] of [
  ['42501', 403],
  ['40001', 409],
  ['22023', 400],
  ['XX000', 503],
])
  test(`a refusal ${code} from the database answers ${status}`, async () => {
    const { send } = await deployed({}, () => ({ status: 400, body: { code, message: 'Refused' } }));
    assert.equal((await send('POST', '/calendar-sync', { body: manageBody })).status, status);
  });

test('a feed with a token that was not signed here is not found', async () => {
  const { send, requests } = await deployed();
  assert.equal((await send('GET', `/calendar-sync/${feedId}.forged.ics`)).status, 404);
  assert.equal(requests.length, 0);
});

test('a feed with a signed token is the calendar of its subscription', async () => {
  const key = await importCalendarSigningKey(signingSecret);
  const token = await signCalendarToken(key, feedId);
  const { send, requests } = await deployed({}, () => ({ status: 200, body: { name: 'Kitchen garden', events: [] } }));
  const response = await send('GET', `/calendar-sync/${token}.ics`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^text\/calendar/);
  assert.match(await response.text(), /^BEGIN:VCALENDAR/);
  assert.equal(requests[0].body.p_feed_id, feedId);
});

test('a signing key in capitals leaves the function unavailable', async () => {
  const { send, requests } = await deployed({ CALENDAR_SYNC_SIGNING_KEY: 'A'.repeat(64) });
  assert.equal((await send('POST', '/calendar-sync', { body: manageBody })).status, 503);
  assert.equal(requests.length, 0);
});

test('without a signing key every request is unavailable', async () => {
  const { send } = await deployed({ CALENDAR_SYNC_SIGNING_KEY: undefined });
  assert.equal((await send('POST', '/calendar-sync', { body: manageBody })).status, 503);
  assert.equal((await send('GET', '/calendar-sync/anything.ics')).status, 503);
});

for (const malformed of ['{x', 'null'])
  test(`a malformed key map ${malformed} leaves the function unavailable, not broken`, async () => {
    const { send } = await deployed({ SUPABASE_PUBLISHABLE_KEYS: malformed });
    assert.equal((await send('POST', '/calendar-sync', { body: manageBody })).status, 503);
  });
