/*
 * The words for a note request the database refused: a message for each refusal that says more
 * than the one text of its kind, and for a photo it no longer accepts. A failure without words
 * says which of loading, saving and deleting did not work. Kept apart from the repository so
 * the UI tests' stand-ins word their failures the same way.
 * See docs/saved-gardens.md, "Garden Notes".
 */

import { otherwise } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { photoTexts } from '@/shared/photos/photoStorage';
import { errorCodes } from '@/shared/supabase/errorCodes';

// What every note request says for a refusal. A changed note keeps its own words: they say
// where to go back to.
const noteTexts: ErrorTexts = {
  ...photoTexts,
  [errorCodes.rowChanged]: 'notes.conflict',
  [errorCodes.notFound]: 'notes.deleted',
  [errorCodes.noteTargetUnavailable]: 'notes.targetUnavailable',
  [errorCodes.recordDateInFuture]: 'notes.invalidDate',
  denied: 'error.accessRemoved',
};

/** Reading the notes of a garden. */
export const noteLoadTexts: ErrorTexts = { ...otherwise('notes.loadFailed'), ...noteTexts };

/** Saving a note, and staging its photo. */
export const noteSaveTexts: ErrorTexts = { ...otherwise('notes.saveFailed'), ...noteTexts };

/** Deleting a note. */
export const noteDeleteTexts: ErrorTexts = { ...otherwise('notes.deleteFailed'), ...noteTexts };
