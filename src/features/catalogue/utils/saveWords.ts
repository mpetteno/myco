/*
 * What a catalogue save says once a press ran: a failure is the error; a save whose catalogue
 * could not be read again is an error too, as the lists on screen may be out of date (the crop
 * editor's words name its Refresh saved entry); a save read again is the message. See docs/catalogues.md, "Using the catalogue".
 */

import { errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

/** The error and the message a form shows; one of them is empty. */
export type SaveWords = { readonly error: string; readonly message: string };

// What a save says when the catalogue was not read again after it: shown as an error.
const UNREAD: readonly TranslationKey[] = ['translation.savedNotReadAgain', 'translation.savedEntryNotReadAgain'];

/** What a save says it did: that it saved, and whether the catalogue was read again after it. */
export function savedKey(readAgain: boolean): TranslationKey {
  return readAgain ? 'translation.catalogueSaved' : 'translation.savedNotReadAgain';
}

/** The words of the last press: its failure, or what `said` (from savedKey) names; empty before one. */
export function saveWords(failure: DataError | undefined, said: TranslationKey | undefined, t: Translator): SaveWords {
  if (failure) return { error: errorText(failure, t), message: '' };
  if (!said) return { error: '', message: '' };
  return UNREAD.includes(said) ? { error: t(said), message: '' } : { error: '', message: t(said) };
}
