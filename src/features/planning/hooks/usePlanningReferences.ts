/*
 * The reference catalogue for the planner and the Advice sidebar, read with the plants through
 * their shared queries. `loaded` is true after a failure too, with `error` set; retry reads again.
 */

import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceModel';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';

/** The reference catalogue as a screen reads it, and the way to read it again after a failure. */
export type PlanningReferences = {
  references: ReferenceTablesWithCrops | null;
  /** The read failed and there is nothing to show. */
  loadFailed: boolean;
  /** An answer came, good or not. */
  loaded: boolean;
  retry: () => void;
};

export function usePlanningReferences(): PlanningReferences {
  const { data, isError, isFetching, refetch } = useWithPlantCatalogue(referenceRead);
  const loadFailed = data === undefined && isError && !isFetching;
  return {
    references: data ?? null,
    loadFailed,
    loaded: data !== undefined || loadFailed,
    retry: () => void refetch(),
  };
}
