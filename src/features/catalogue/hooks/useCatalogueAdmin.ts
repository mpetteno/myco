/*
 * Whether the person administers the catalogue, read through the shared query. A failure is
 * kept, so the page can say the administrator sections are hidden and try again; it is kept
 * while the check is read again too, as the store reads a failed check again for each new
 * reader, so a page opened then neither hides what is shown nor opens again in a loop.
 */

import { useQuery } from '@tanstack/react-query';

import { administratorQuery } from '@/features/catalogue/api/queries';

/** The administrator flag, whether its read answered or failed, and a way to read it again. */
export type CatalogueAdmin = {
  readonly value: boolean;
  /** The read answered or failed: `value` is no longer a guess. */
  readonly known: boolean;
  readonly failed: boolean;
  readonly retry: () => void;
};

export function useCatalogueAdmin(): CatalogueAdmin {
  const { data, errorUpdateCount, refetch } = useQuery(administratorQuery);
  // Unlike isError, which a read again clears until it answers.
  const failedOnce = errorUpdateCount > 0;
  return {
    value: data ?? false,
    known: data !== undefined || failedOnce,
    failed: failedOnce && data === undefined,
    retry: () => void refetch(),
  };
}
