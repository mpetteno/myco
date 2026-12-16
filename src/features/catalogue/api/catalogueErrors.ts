/*
 * The message for each code the database refuses a catalogue request with: not an administrator,
 * a stale version, an entry someone removed, a duplicate, a broken reference or an invalid field. A failure with any other
 * code, or none, reads as a lost connection. A refused removal has its own messages, which name
 * what still uses the entry. Kept apart from the repositories so the UI tests' stand-ins throw
 * the same errors. See docs/database.md, "Error codes".
 */

import { errorText, toDataError } from '@/shared/errors/dataError';
import type { DataError, ErrorTexts } from '@/shared/errors/dataError';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { english } from '@/shared/i18n/i18n';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of the catalogue for each refusal, and for a lost connection. */
export const catalogueTexts: ErrorTexts = {
  [errorCodes.notAllowed]: 'translation.errorAdmin',
  [errorCodes.rowChanged]: 'translation.errorStale',
  [errorCodes.notFound]: 'translation.errorRemoved',
  [errorCodes.duplicate]: 'translation.errorDuplicate',
  [errorCodes.brokenReference]: 'translation.errorReference',
  [errorCodes.checkFailed]: 'translation.errorFields',
  [errorCodes.numberOutOfRange]: 'translation.errorFields',
  offline: 'translation.errorConnection',
};

/** The kinds of catalogue entry that can be removed, each by its own database function. */
export type CatalogueRemovalKind =
  | 'mulch_type'
  | 'cultivar'
  | 'plant_family'
  | 'crop'
  | 'seed_mixture'
  | 'mulch_category'
  | 'product_category';

// What still uses an entry of each kind, when the database refuses to remove it.
const inUseMessages: Partial<Record<CatalogueRemovalKind, TranslationKey>> = {
  cultivar: 'catalogue.cultivarInUse',
  plant_family: 'catalogue.familyInUse',
  crop: 'catalogue.cropInUse',
  mulch_category: 'catalogue.categoryInUse',
};

/** The failure to show when the database refuses to remove an entry of `kind`. */
export function catalogueRemovalError(kind: CatalogueRemovalKind, problem: unknown): DataError {
  const messages: ErrorTexts = {
    [errorCodes.notAllowed]: 'catalogue.removalAdminOnly',
    [errorCodes.rowChanged]: 'catalogue.removalStale',
    [errorCodes.brokenReference]: inUseMessages[kind] ?? 'catalogue.removalInUse',
    offline: 'catalogue.removalFailed',
  };
  return toDataError(problem, messages);
}

export function catalogueError(problem: unknown): DataError {
  return toDataError(problem, catalogueTexts);
}

export function catalogueErrorMessage(problem: unknown, t: Translator = english): string {
  const error = catalogueError(problem);
  return errorText(error, t);
}
