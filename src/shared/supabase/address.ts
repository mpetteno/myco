/*
 * Where the browser reaches Supabase. A built app asks VITE_SUPABASE_URL. Under the dev server
 * it asks the page's own host, and the dev server passes Supabase's paths on to VITE_SUPABASE_URL
 * (config/vite/supabase.ts): a phone on the same network then signs in through the computer that
 * serves the page, where 127.0.0.1 would name the phone itself.
 * See docs/deployment.md, "Local development".
 */

/** The address the Supabase client asks, or '' while none is configured. `page` is the app's start. */
export function supabaseAddress(
  configured: string | undefined,
  { development, page }: { development: boolean; page: string },
): string {
  const url = withoutTrailingSlash(configured ?? '');
  return url && development ? withoutTrailingSlash(page) : url;
}

function withoutTrailingSlash(address: string): string {
  return address.trim().replace(/\/+$/, '');
}
