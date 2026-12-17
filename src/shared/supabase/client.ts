/*
 * The app's one Supabase client, made on first use from VITE_SUPABASE_URL and
 * VITE_SUPABASE_PUBLISHABLE_KEY; it throws while either is missing. Only *Repository.ts files
 * may import it: tests/architecture/backend-boundary.test.mjs refuses any other.
 * See docs/architecture.md, "Backend boundary".
 */

import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (client) return client;
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.development.local (see .env.example), then restart Vite.',
    );
  }
  // A read that got no answer is not asked again here: the app decides about a second try.
  client = createClient(url, key, { db: { retry: false } });
  return client;
}
