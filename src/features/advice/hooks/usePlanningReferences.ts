/*
 * The reference catalogue for the planner and the Advice sidebar, read through the shared
 * query. `loaded` is true after a failure too, with `error` set; retry reads again.
 */

import { useQuery } from '@tanstack/react-query';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { referenceQuery } from '@/features/catalogue/api/queries';

/** The reference catalogue as a screen reads it, and the way to read it again after a failure. */
export type PlanningReferences = {
  references: ReferenceData | null;
  /** The read failed and there is nothing to show. */
  error: boolean;
  /** An answer came, good or not. */
  loaded: boolean;
  retry: () => void;
};

export function usePlanningReferences(): PlanningReferences {
  const { data, isError, isFetching, refetch } = useQuery(referenceQuery);
  const error = data === undefined && isError && !isFetching;
  return { references: data ?? null, error, loaded: data !== undefined || error, retry: () => void refetch() };
}
