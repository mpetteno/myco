/*
 * The failure a repository reports to a screen: an error that carries the key of its message,
 * when it has one, and says whether the row changed elsewhere (a conflict). Its own text is
 * English, for logs. A refusal code of the database becomes one through a table from code to
 * message key. See docs/localization.md, "Text stays in the catalogs".
 */

import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { errorCodes, errorCodeOf } from '@/shared/supabase/errorCodes';

type StorageErrorDetails = { conflict?: boolean; translationKey?: TranslationKey };

export class GardenStorageError extends Error {
  readonly conflict: boolean;
  readonly translationKey?: TranslationKey;

  constructor(message: string, { conflict = false, translationKey }: StorageErrorDetails = {}) {
    super(message);
    this.conflict = conflict;
    this.translationKey = translationKey;
  }
}

/** The error a person reads in their own language. Its message is the English text, for logs. */
export function storageError(
  translationKey: TranslationKey,
  { conflict = false }: { conflict?: boolean } = {},
): GardenStorageError {
  return new GardenStorageError(english(translationKey), { conflict, translationKey });
}

/** What to show for a failure: its message in the reader's language when it has one. */
export function storageErrorText(error: Pick<GardenStorageError, 'translationKey' | 'message'>, t: Translator): string {
  return error.translationKey ? t(error.translationKey) : error.message;
}

/** The message for each database code a request can be refused with. */
export type CodeMessages = Readonly<Record<string, TranslationKey>>;

/** The message a refused request's code has in `messages`, if any. */
export function messageForCode(problem: unknown, messages: CodeMessages): TranslationKey | undefined {
  const code = errorCodeOf(problem);
  return code !== null && Object.hasOwn(messages, code) ? messages[code] : undefined;
}

/** Whether a request was refused because the row changed since it was loaded. */
export function changedElsewhere(problem: unknown): boolean {
  return errorCodeOf(problem) === errorCodes.rowChanged;
}

/** The failure to show for a refused request whose code is in `messages`. A row changed elsewhere is a conflict. */
export function storageErrorForCode(problem: unknown, messages: CodeMessages): GardenStorageError | null {
  const key = messageForCode(problem, messages);
  return key ? storageError(key, { conflict: changedElsewhere(problem) }) : null;
}

const gardenMessages: CodeMessages = {
  [errorCodes.notAllowed]: 'editor.permission',
  [errorCodes.checkFailed]: 'editor.invalidStorage',
};

/** Any failure of a garden request as an error to show: a code outside the table reads as a lost connection. */
export function gardenStorageError(error: unknown): GardenStorageError {
  if (error instanceof GardenStorageError) return error;
  return storageErrorForCode(error, gardenMessages) ?? storageError('editor.connection');
}
