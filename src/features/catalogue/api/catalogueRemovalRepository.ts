/*
 * Removes one catalogue entry through the database function of its kind, named once in the
 * table below. The call names the loaded version; the database refuses a stale one, a caller who
 * is not an administrator, and an entry still in use (catalogueErrors.ts has the messages).
 * See docs/catalogues.md, "Remove catalogue entries".
 */

import { getSupabaseClient } from '@/shared/supabase/client';

import { catalogueRemovalError } from './catalogueErrors';
import type { CatalogueRemovalKind } from './catalogueErrors';

const deleteFunctions = {
  mulch_type: 'delete_mulch_type',
  cultivar: 'delete_cultivar',
  plant_family: 'delete_plant_family',
  plant_type: 'delete_plant_type',
  seed_mixture: 'delete_seed_mixture',
  mulch_category: 'delete_mulch_category',
  product_category: 'delete_product_category',
} as const satisfies Record<CatalogueRemovalKind, string>;

export async function removeCatalogueEntry(
  kind: CatalogueRemovalKind,
  current: { id: string; version: number },
): Promise<void> {
  const { error } = await getSupabaseClient().rpc(deleteFunctions[kind], {
    p_entry_id: current.id,
    p_expected_version: current.version,
  });
  if (error) throw catalogueRemovalError(kind, error);
}
