/*
 * The crop catalogue for a manual seedbed sowing of a crop not yet in the seedbed, read through
 * the shared query. Undefined while it is read, null when the read failed; a sowing of a listed
 * crop reads nothing.
 */

import { useQuery } from '@tanstack/react-query';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { ManualSowing } from '@/domain/seedbed/seedbed';
import { plantCatalogueQuery } from '@/features/catalogue/api/queries';

/** The catalogue as read and a way to read it again. */
export type SowingCatalogue = {
  /** Undefined while reading, null after a failed read. */
  readonly catalogue: PlantCatalogue | null | undefined;
  readonly retry: () => void;
};

export function useSowingCatalogue(group: ManualSowing | undefined): SowingCatalogue {
  const { data, isError, isFetching, refetch } = useQuery({ ...plantCatalogueQuery, enabled: !group });
  return { catalogue: data ?? (isError && !isFetching ? null : undefined), retry: () => void refetch() };
}
