/*
 * How a stand-in fails as its repository does: with the app's error, worded by the same table.
 * Apart from fixture.ts, which the tests load without a build and so imports only types.
 */

import { toDataError } from '@/shared/errors/dataError';
import type { DataError, ErrorTexts } from '@/shared/errors/dataError';

/** The error mapping of a repository that words its failures with `texts`. */
export const wordedBy =
  (texts: ErrorTexts) =>
  (problem: unknown): DataError =>
    toDataError(problem, texts);
