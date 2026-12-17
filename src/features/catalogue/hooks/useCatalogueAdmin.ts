/*
 * Whether the person administers the catalogue, read through the shared query. A failure is
 * kept, so the page can say the administrator sections are hidden and try again.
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
  const { data, isError, refetch } = useQuery(administratorQuery);
  return {
    value: data ?? false,
    known: data !== undefined || isError,
    failed: isError && data === undefined,
    retry: () => void refetch(),
  };
}
