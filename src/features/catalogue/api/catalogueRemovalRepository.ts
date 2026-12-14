/*
 * Removes one catalogue entry by calling remove_<kind>, so each kind listed here needs a
 * database function of that name. The call names the loaded version; the database refuses a
 * stale one, a caller who is not an administrator, and an entry still in use.
 * See docs/catalogues.md, "Remove catalogue entries".
 */

import { storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';

export type CatalogueRemovalKind =
  | 'mulch_type'
  | 'cultivar'
  | 'plant_family'
  | 'plant_type'
  | 'seed_mixture'
  | 'mulch_category'
  | 'product_category';

// What still uses an entry of each kind, when the database refuses to remove it.
const inUseMessages: Partial<Record<CatalogueRemovalKind, TranslationKey>> = {
  cultivar: 'catalogue.cultivarInUse',
  plant_family: 'catalogue.familyInUse',
  plant_type: 'catalogue.cropInUse',
  mulch_category: 'catalogue.categoryInUse',
};

export async function removeCatalogueEntry(
  kind: CatalogueRemovalKind,
  current: { id: string; version: number },
): Promise<void> {
  const { error } = await getSupabaseClient().rpc(`remove_${kind}`, {
    p_entry_id: current.id,
    p_expected_version: current.version,
  });
  if (!error) return;
  const messages: CodeMessages = {
    [errorCodes.notAllowed]: 'catalogue.removalAdminOnly',
    [errorCodes.rowChanged]: 'catalogue.removalStale',
    [errorCodes.brokenReference]: inUseMessages[kind] ?? 'catalogue.removalInUse',
  };
  throw storageErrorForCode(error, messages) ?? storageError('catalogue.removalFailed');
}
