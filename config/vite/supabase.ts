/*
 * The paths the dev server passes on to Supabase, so the app under `npm run dev` asks the page's
 * own host (src/shared/supabase/address.ts) and works from any device that opens the page.
 * A built app asks Supabase directly. See docs/deployment.md, "Local development".
 */

import type { ProxyOptions } from 'vite';

// The Supabase services the app uses; Realtime is off (supabase/config.jsonc).
const paths = ['/auth/v1', '/rest/v1', '/storage/v1', '/functions/v1'];

/** Each Supabase path, passed on to `target`; nothing while no address is configured. */
export function supabaseProxy(target: string | undefined): Record<string, ProxyOptions> {
  const url = (target ?? '').trim().replace(/\/+$/, '');
  return url ? Object.fromEntries(paths.map((path) => [path, { target: url, changeOrigin: true }])) : {};
}
