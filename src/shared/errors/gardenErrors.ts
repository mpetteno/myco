/*
 * The failure a repository reports to a screen: an error that carries the key of its message,
 * when it has one, and says whether the row changed elsewhere (a conflict). Its own text is
 * English, for logs. A refusal code of the database becomes one through a table from code to
 * message key. See docs/localization.md, "Text stays in the catalogs".
 */

import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { errorCodes, errorCodeOf, errorKindOfCode } from '@/shared/supabase/errorCodes';

type MessageValues = Readonly<Record<string, string | number>>;

type StorageErrorDetails = { conflict?: boolean; translationKey?: TranslationKey; values?: MessageValues };

/** The message for each database code a request can be refused with. */
export type CodeMessages = Readonly<Record<string, TranslationKey>>;

const gardenMessages: CodeMessages = {
  [errorCodes.notAllowed]: 'editor.permission',
  [errorCodes.checkFailed]: 'editor.invalidStorage',
};

export class GardenStorageError extends Error {
  readonly conflict: boolean;
  readonly translationKey?: TranslationKey;
  /** The values the message is worded with. */
  readonly values?: MessageValues;

  constructor(message: string, { conflict = false, translationKey, values }: StorageErrorDetails = {}) {
    super(message);
    this.conflict = conflict;
    this.translationKey = translationKey;
    this.values = values;
  }
}

/** The error a person reads in their own language. Its message is the English text, for logs. */
export function storageError(
  translationKey: TranslationKey,
  { conflict = false, values }: { conflict?: boolean; values?: MessageValues } = {},
): GardenStorageError {
  return new GardenStorageError(english(translationKey, values), { conflict, translationKey, values });
}

/**
 * Runs a check that words its failure with a translator, and returns that failure as an error with
 * the key and values that worded it, so a screen shows it in the reader's language; null when the
 * check passes. A repository runs the domain checks this way before it sends anything.
 */
export function validationError(check: (t: Translator) => string | null): GardenStorageError | null {
  const worded: { key: TranslationKey; values?: MessageValues; text: string }[] = [];
  const problem = check((key, values) => {
    const text = english(key, values);
    worded.push({ key, values, text });
    return text;
  });
  if (!problem) return null;
  const source = [...worded].reverse().find((item) => item.text === problem);
  return source ? storageError(source.key, { values: source.values }) : new GardenStorageError(problem);
}

/** What to show for a failure: its message in the reader's language when it has one. */
export function storageErrorText(
  error: Pick<GardenStorageError, 'translationKey' | 'message' | 'values'>,
  t: Translator,
): string {
  return error.translationKey ? t(error.translationKey, error.values) : error.message;
}

/** The message a refused request's code has in `messages`, if any. */
export function messageForCode(problem: unknown, messages: CodeMessages): TranslationKey | undefined {
  const code = errorCodeOf(problem);
  return code !== null && Object.hasOwn(messages, code) ? messages[code] : undefined;
}

/** Whether a request was refused because the row changed since it was loaded. */
export function changedElsewhere(problem: unknown): boolean {
  const code = errorCodeOf(problem);
  return code !== null && errorKindOfCode(code) === 'conflict';
}

/** The failure to show for a refused request whose code is in `messages`. A row changed elsewhere is a conflict. */
export function storageErrorForCode(problem: unknown, messages: CodeMessages): GardenStorageError | null {
  const key = messageForCode(problem, messages);
  return key ? storageError(key, { conflict: changedElsewhere(problem) }) : null;
}

/** Any failure of a garden request as an error to show: a code outside the table reads as a lost connection. */
export function gardenStorageError(error: unknown): GardenStorageError {
  if (error instanceof GardenStorageError) return error;
  return storageErrorForCode(error, gardenMessages) ?? storageError('editor.connection');
}
