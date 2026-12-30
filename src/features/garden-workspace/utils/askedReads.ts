/*
 * The reads the workspace asks the store for, as the work and the draft list make them: a read
 * asked for marks its copy out of date and reads it again, joining a read the store has started
 * when it is the garden's first; its failure shows until a read answers after it. A read the
 * store makes on its own fails quietly, unless there is nothing to show. See
 * docs/architecture.md, "Loaded data".
 */

import { isCancelledError } from '@tanstack/react-query';
import type { InvalidateQueryFilters, QueryClient } from '@tanstack/react-query';

import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';

/** How a read the workspace asked for failed, and when: a read that answers later hides it. */
export type Failure = { readonly error: DataError; readonly at: number };

/**
 * Marks a copy out of date, which the store reads again where a screen shows it. The first read
 * of a garden joins a read the store has started; a later one replaces it, and a read that
 * replaces this one answers for it.
 */
export function readNow(client: QueryClient, copy: InvalidateQueryFilters, first: boolean): Promise<void> {
  // The store replaces a read in flight only once the copy has data: before that, its answer may
  // be older than a save made meanwhile, so a later read stops it first.
  if (!first) void client.cancelQueries(copy);
  return client.invalidateQueries(copy, { throwOnError: true, cancelRefetch: !first }).catch(unlessReplaced);
}

/** What an asked read answered, or how it failed and when. */
export function settled<T>(read: Promise<T>): Promise<{ value?: T; failure?: Failure }> {
  return read.then(
    (value) => ({ value }),
    (problem: unknown) => ({ failure: { error: toDataError(problem), at: Date.now() } }),
  );
}

/**
 * The failure a screen shows: the last read's, when there is nothing to show; else the asked
 * read's, until a read answers after it.
 */
export function shownFailure(
  read: { isError: boolean; data: unknown; error: unknown; dataUpdatedAt: number },
  asked: Failure | undefined,
): DataError | undefined {
  if (read.isError && read.data === undefined) return toDataError(read.error);
  return asked && read.dataUpdatedAt <= asked.at ? asked.error : undefined;
}

// A read replaced by a newer one is no failure: the newer one's answer counts.
function unlessReplaced(problem: unknown): void {
  if (!isCancelledError(problem)) throw problem;
}
