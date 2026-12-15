/*
 * Removes one catalogue entry by calling remove_<kind>, so each kind CatalogueRemovalKind lists
 * (catalogueErrors.ts, with the messages of a refusal) needs a database function of that name.
 * The call names the loaded version; the database refuses a stale one, a caller who is not an
 * administrator, and an entry still in use.
 * See docs/catalogues.md, "Remove catalogue entries".
 */

import { getSupabaseClient } from '@/shared/supabase/client';

import { catalogueRemovalError } from './catalogueErrors';
import type { CatalogueRemovalKind } from './catalogueErrors';

export async function removeCatalogueEntry(
  kind: CatalogueRemovalKind,
  current: { id: string; version: number },
): Promise<void> {
  const { error } = await getSupabaseClient().rpc(`remove_${kind}`, {
    p_entry_id: current.id,
    p_expected_version: current.version,
  });
  if (error) throw catalogueRemovalError(kind, error);
}
