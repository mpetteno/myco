/*
 * The message for a refused note request: the database's refusal codes and photo failures
 * become messages here, anything else gets the caller's fallback. Kept apart from the
 * repository so the UI tests' stand-ins report the same messages.
 * See docs/saved-gardens.md, "Garden Notes".
 */

import { DataError, messageForCode } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { photoError } from '@/shared/photos/photoStorage';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of the notes for each refusal. */
export const noteTexts: ErrorTexts = {
  [errorCodes.rowChanged]: 'notes.conflict',
  [errorCodes.notAllowed]: 'notes.unavailable',
  [errorCodes.notFound]: 'notes.deleted',
  [errorCodes.noteTargetUnavailable]: 'notes.targetUnavailable',
  [errorCodes.recordDateInFuture]: 'notes.invalidDate',
};

export function noteError(error: unknown, fallback: TranslationKey): TranslationKey {
  if (error instanceof DataError) return error.messageKey ?? fallback;
  return messageForCode(error, noteTexts) ?? photoError(error) ?? fallback;
}
