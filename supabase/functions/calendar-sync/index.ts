/*
 * The calendar feed of a garden, over HTTP. A POST from the app carries the person's session:
 * the database checks that they own the garden and loads or changes the subscription, and the
 * answer adds its signed token. A GET of <token>.ics, from a calendar app with no session, checks
 * the signature and reads the feed as service role. See docs/deployment.md, "Calendar sync".
 */

import { createClient } from '@supabase/supabase-js';

import { errorCodes } from './errorCodes.ts';
import { serializeCalendar } from './ical.ts';
import { importCalendarSigningKey, signCalendarToken, verifyCalendarToken } from './token.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const responseHeaders = { ...corsHeaders, 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
const signingKey = importCalendarSigningKey(Deno.env.get('CALENDAR_SYNC_SIGNING_KEY'));
const supabaseUrl = Deno.env.get('SUPABASE_URL');
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

// The `default` key of a JSON key map, or the older single-key variable. A map that does not parse,
// or has no string `default`, counts as missing, so the function answers 503 instead of failing to load.
function projectKey(mapVariable: string, legacyVariable: string): string | undefined {
  return defaultKey(Deno.env.get(mapVariable)) ?? Deno.env.get(legacyVariable);
}

function defaultKey(keys: string | undefined): string | undefined {
  if (!keys) return undefined;
  try {
    const map: unknown = JSON.parse(keys);
    const key = map && typeof map === 'object' ? (map as { default?: unknown }).default : undefined;
    return typeof key === 'string' ? key : undefined;
  } catch {
    return undefined;
  }
}

const publishableKey = projectKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const serviceKey = projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const supabaseAdmin = supabaseUrl && serviceKey ? createClient(supabaseUrl, serviceKey, { auth }) : undefined;
const unavailable = () => new Response(null, { status: 503, headers: responseHeaders });
const preflightHeaders = { ...responseHeaders, 'Access-Control-Max-Age': '7200' };
const notFound = () => new Response(null, { status: 404, headers: responseHeaders });

// The database's refusals the app can act on; any other failure is 503, and written to the log.
const refusals: Record<string, number> = {
  [errorCodes.invalidInput]: 400,
  [errorCodes.malformedValue]: 400,
  [errorCodes.notAllowed]: 403,
  [errorCodes.rowChanged]: 409,
};

// Says in the function's log which database function failed and why; never the garden or the link.
function failed(name: string, error: { code: string; message: string }) {
  console.error(`${name} failed: ${error.code} ${error.message}`);
  return unavailable();
}

type ManageBody = {
  gardenId: string;
  action: string;
  expectedFeedId?: string;
  statuses?: string[];
  activityTypes?: string[];
};

// The database function for each action the app sends, with its arguments; undefined for an action it does not know.
function subscriptionCall(body: ManageBody) {
  const garden = { p_garden_id: body.gardenId };
  const change = { ...garden, p_expected_feed_id: body.expectedFeedId ?? null };
  switch (body.action) {
    case 'load':
      return { name: 'load_garden_calendar_subscription', args: garden };
    case 'save':
      return {
        name: 'save_garden_calendar_subscription',
        args: { ...change, p_statuses: body.statuses ?? null, p_activity_types: body.activityTypes ?? null },
      };
    case 'reset':
      return { name: 'reset_garden_calendar_subscription', args: change };
    case 'disable':
      return { name: 'delete_garden_calendar_subscription', args: change };
    default:
      return undefined;
  }
}

async function manage(request: Request) {
  const key = await signingKey;
  if (!key || !supabaseUrl || !publishableKey) return unavailable();
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return new Response(null, { status: 401, headers: responseHeaders });
  // PostgREST validates the session JWT. The RPC checks auth.uid() against the garden owner.
  const supabase = createClient(supabaseUrl, publishableKey, {
    auth,
    global: { headers: { Authorization: authorization } },
  });

  const body = await request.json().catch(() => null);
  const call = body && typeof body.gardenId === 'string' ? subscriptionCall(body) : undefined;
  if (!call) return new Response(null, { status: 400, headers: responseHeaders });
  const { data: subscription, error, status: rpcStatus } = await supabase.rpc(call.name, call.args);
  if (error) {
    const status = rpcStatus === 401 || rpcStatus === 403 ? rpcStatus : refusals[error.code];
    return status ? new Response(null, { status, headers: responseHeaders }) : failed(call.name, error);
  }
  if (!subscription) return Response.json(null, { headers: responseHeaders });
  const token = await signCalendarToken(key, subscription.feedId);
  return Response.json({ ...subscription, token }, { headers: responseHeaders });
}

async function feed(request: Request) {
  const key = await signingKey;
  if (!key || !supabaseAdmin) return unavailable();

  const path = new URL(request.url).pathname;
  const match = /\/calendar-sync\/([^/]+)\.ics$/.exec(path);
  if (!match) return notFound();
  const feedId = await verifyCalendarToken(key, match[1]);
  if (!feedId) return notFound();

  const name = 'read_garden_calendar_feed';
  const { data, error } = await supabaseAdmin.rpc(name, { p_feed_id: feedId });
  if (error) return failed(name, error);
  if (!data) return notFound();

  return new Response(request.method === 'HEAD' ? null : serializeCalendar(data), {
    headers: { ...responseHeaders, 'Content-Type': 'text/calendar; charset=utf-8' },
  });
}

export default {
  fetch(request: Request) {
    switch (request.method) {
      case 'OPTIONS':
        return new Response(null, { status: 204, headers: preflightHeaders });
      case 'POST':
        return /\/calendar-sync\/?$/.test(new URL(request.url).pathname) ? manage(request) : notFound();
      case 'GET':
      case 'HEAD':
        return feed(request);
      default:
        return new Response(null, { status: 405, headers: responseHeaders });
    }
  },
};
