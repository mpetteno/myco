/*
 * The message for each code the database refuses a catalogue request with: not an administrator,
 * an entry someone removed, a duplicate, a broken reference or an invalid field. A lost
 * connection, a stale version and any other code read as the one text of their kind. A refused
 * removal has its own messages, which name what still uses the entry. Kept apart from the repositories so the UI tests' stand-ins throw
 * the same errors. See docs/database.md, "Error codes".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of the catalogue for each refusal. */
export const catalogueTexts: ErrorTexts = {
  [errorCodes.notAllowed]: 'catalogue.errorAdmin',
  [errorCodes.notFound]: 'catalogue.errorRemoved',
  [errorCodes.duplicate]: 'catalogue.errorDuplicate',
  [errorCodes.brokenReference]: 'catalogue.errorReference',
  [errorCodes.checkFailed]: 'catalogue.errorFields',
  [errorCodes.numberOutOfRange]: 'catalogue.errorFields',
};

const catalogueRemovalKinds = [
  'mulch_type',
  'cultivar',
  'plant_family',
  'crop',
  'seed_mixture',
  'mulch_category',
  'product_category',
] as const;

export type CatalogueRemovalKind = (typeof catalogueRemovalKinds)[number];

// What still uses an entry of each kind, when the database refuses to remove it.
const inUseMessages: Partial<Record<CatalogueRemovalKind, TranslationKey>> = {
  cultivar: 'catalogue.cultivarInUse',
  plant_family: 'catalogue.familyInUse',
  crop: 'catalogue.cropInUse',
  mulch_category: 'catalogue.categoryInUse',
};

/** The words for a refused removal of an entry of `kind`. */
export function removalTexts(kind: CatalogueRemovalKind): ErrorTexts {
  return {
    [errorCodes.notAllowed]: 'catalogue.removalAdminOnly',
    [errorCodes.brokenReference]: inUseMessages[kind] ?? 'catalogue.removalInUse',
  };
}
