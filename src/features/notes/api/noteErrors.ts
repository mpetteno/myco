/*
 * The message for a refused note request: the database's refusal codes and photo failures
 * become messages here, anything else gets the caller's fallback. Kept apart from the
 * repository so the UI tests' stand-ins report the same messages.
 * See docs/saved-gardens.md, "Garden Notes".
 */

import { messageForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { photoError } from '@/shared/photos/photoStorage';
import { errorCodes } from '@/shared/supabase/errorCodes';

const noteMessages: CodeMessages = {
  [errorCodes.rowChanged]: 'notes.conflict',
  [errorCodes.notAllowed]: 'notes.unavailable',
  [errorCodes.notFound]: 'notes.deleted',
  [errorCodes.noteTargetUnavailable]: 'notes.targetUnavailable',
  [errorCodes.recordDateInFuture]: 'notes.invalidDate',
};

export function noteError(error: unknown, fallback: TranslationKey): TranslationKey {
  return messageForCode(error, noteMessages) ?? photoError(error) ?? fallback;
}
