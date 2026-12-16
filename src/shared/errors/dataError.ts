/*
 * The one error every failure becomes. A DataError says what kind of failure it is (see
 * ErrorKind in shared/supabase/errorCodes.ts), names the database code that refused when the app
 * has a name for it, and carries the key of its message with the values that word it. Its own
 * text is English, for logs. toDataError makes one from whatever the Supabase client reported,
 * with the caller's own words for a code or a kind; errorText gives the text a person reads.
 * See docs/localization.md, "Text stays in the catalogs".
 */

import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { errorCodeOf, errorCodes, errorKindOfCode, errorNameOfCode } from '@/shared/supabase/errorCodes';
import type { ErrorCodeName, ErrorKind } from '@/shared/supabase/errorCodes';

type MessageValues = Readonly<Record<string, string | number>>;

type DataErrorDetails = {
  messageKey?: TranslationKey;
  values?: MessageValues;
  refusal?: ErrorCodeName;
  text?: string;
  /** For logs, when the error has no message key and no text. */
  message?: string;
  cause?: unknown;
};

/**
 * The words an operation has for a failure: a message key by database code, or by kind
 * (`offline`, `conflict`…). A code wins over its kind.
 */
export type ErrorTexts = Readonly<Record<string, TranslationKey>>;

/** The words of the garden requests; they move to the gardens with step 17. */
export const gardenTexts: ErrorTexts = {
  [errorCodes.notAllowed]: 'editor.permission',
  [errorCodes.checkFailed]: 'editor.invalidStorage',
  offline: 'editor.connection',
};

export class DataError extends Error {
  readonly kind: ErrorKind;
  /** The name of the database code that refused, when the app names it. */
  readonly refusal?: ErrorCodeName;
  readonly messageKey?: TranslationKey;
  /** The values the message is worded with. */
  readonly values?: MessageValues;
  /** Words without a key, shown as they are: a check composed them, or they are translated already. */
  readonly text?: string;

  constructor(kind: ErrorKind, { messageKey, values, refusal, text, message, cause }: DataErrorDetails = {}) {
    super(messageKey ? english(messageKey, values) : (text ?? message ?? kind), { cause });
    this.name = 'DataError';
    this.kind = kind;
    this.refusal = refusal;
    this.messageKey = messageKey;
    this.values = values;
    this.text = text;
  }
}

/**
 * A failure of the app's own making, worded by `messageKey`: a rule said no (`refused`, the
 * default), or the kind the caller names. Its message is the English text, for logs.
 */
export function dataError(
  messageKey: TranslationKey,
  { kind = 'refused', values }: { kind?: ErrorKind; values?: MessageValues } = {},
): DataError {
  return new DataError(kind, { messageKey, values });
}

/**
 * Runs a check that words its failure with a translator, and returns that failure as an invalid
 * error with the key and values that worded it, so a screen shows it in the reader's language;
 * null when the check passes. A repository runs the domain checks this way before it sends anything.
 */
export function validationError(check: (t: Translator) => string | null): DataError | null {
  const worded: { key: TranslationKey; values?: MessageValues; text: string }[] = [];
  const problem = check((key, values) => {
    const text = english(key, values);
    worded.push({ key, values, text });
    return text;
  });
  if (!problem) return null;
  const source = [...worded].reverse().find((item) => item.text === problem);
  return source
    ? dataError(source.key, { kind: 'invalid', values: source.values })
    : new DataError('invalid', { text: problem });
}

/**
 * Any failure as a DataError. The app's own error passes through unchanged. Anything else gets
 * its kind from its database code, else from its HTTP status, else it is `offline`: no answer
 * came. `texts` are the caller's words, by code or by kind; a code without a name that the
 * caller has words for is a refusal. A failure the table has no words for reads as its lost
 * connection.
 */
export function toDataError(problem: unknown, texts: ErrorTexts = {}): DataError {
  if (problem instanceof DataError) return problem;
  const code = errorCodeOf(problem) || null;
  const kind = code === null ? kindWithoutCode(problem) : errorKindOfCode(code);
  const ownWords = code === null ? undefined : textIn(texts, code);
  return new DataError(ownWords && kind === 'unknown' ? 'refused' : kind, {
    messageKey: ownWords ?? textIn(texts, kind) ?? textIn(texts, 'offline'),
    refusal: code === null ? undefined : errorNameOfCode(code),
    message: messageOf(problem),
    cause: problem,
  });
}

/**
 * A failure the app read out of an answer that did come: no row where one was asked for
 * (`gone`), an update that changed none (`conflict`). Worded as toDataError words that kind.
 */
export function dataErrorOfKind(kind: ErrorKind, texts: ErrorTexts = {}): DataError {
  return new DataError(kind, { messageKey: textIn(texts, kind) ?? textIn(texts, 'offline') });
}

/**
 * What a person reads for anything that was thrown: the error's message in their language, or
 * its own words. What is not the app's error and has no words reads as a lost connection.
 */
export function errorText(problem: unknown, t: Translator): string {
  const error = toDataError(problem);
  if (error.messageKey) return t(error.messageKey, error.values);
  return error.text ?? t('error.offline');
}

/** The message a refused request's code has in `messages`, if any. */
export function messageForCode(problem: unknown, messages: ErrorTexts): TranslationKey | undefined {
  const code = errorCodeOf(problem);
  return code === null ? undefined : textIn(messages, code);
}

/** Whether a request was refused because the row changed since it was loaded. */
export function changedElsewhere(problem: unknown): boolean {
  const code = errorCodeOf(problem);
  return code !== null && errorKindOfCode(code) === 'conflict';
}

/**
 * Any failure of a garden request as an error to show, with `texts` for the words of one
 * operation: a code outside both tables reads as a lost connection.
 */
export function gardenStorageError(error: unknown, texts: ErrorTexts = {}): DataError {
  return toDataError(error, { ...gardenTexts, ...texts });
}

const textIn = (texts: ErrorTexts, name: string): TranslationKey | undefined =>
  Object.hasOwn(texts, name) ? texts[name] : undefined;

// The answer's status when the failure has no database code: an Edge Function's is in `context`,
// and storage says what it meant in `statusCode`. Zero when no answer came.
function statusOf(problem: unknown): number {
  if (!problem || typeof problem !== 'object') return 0;
  const context = 'context' in problem ? problem.context : undefined;
  const candidates = [
    context && typeof context === 'object' && 'status' in context ? context.status : undefined,
    'statusCode' in problem ? problem.statusCode : undefined,
    'status' in problem ? problem.status : undefined,
  ];
  for (const candidate of candidates) {
    const status = typeof candidate === 'string' && candidate ? Number(candidate) : candidate;
    if (typeof status === 'number' && Number.isInteger(status) && status > 0) return status;
  }
  return 0;
}

function kindWithoutCode(problem: unknown): ErrorKind {
  const status = statusOf(problem);
  if (status === 0) return 'offline';
  if (status === 400 || status === 422) return 'invalid';
  if (status === 401 || status === 403) return 'denied';
  if (status === 404 || status === 410) return 'gone';
  return status === 409 ? 'conflict' : 'unknown';
}

function messageOf(problem: unknown): string | undefined {
  const message = problem && typeof problem === 'object' && 'message' in problem ? problem.message : undefined;
  return typeof message === 'string' && message ? message : undefined;
}
