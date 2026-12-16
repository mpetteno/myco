/*
 * The words for a note request the database refused: a message for each refusal code, and for a
 * photo it no longer accepts. Any other failure has no words here: each screen has its own for
 * a note that did not load, save or delete. Kept apart from the repository so the UI tests'
 * stand-ins word their failures the same way. See docs/saved-gardens.md, "Garden Notes".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { photoTexts } from '@/shared/photos/photoStorage';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of the notes for each refusal. */
export const noteTexts: ErrorTexts = {
  ...photoTexts,
  [errorCodes.rowChanged]: 'notes.conflict',
  [errorCodes.notAllowed]: 'notes.unavailable',
  [errorCodes.notFound]: 'notes.deleted',
  [errorCodes.noteTargetUnavailable]: 'notes.targetUnavailable',
  [errorCodes.recordDateInFuture]: 'notes.invalidDate',
};
