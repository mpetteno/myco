/*
 * The regions a garden may be in, read through the shared query. Until they are read, or when
 * the read failed, every supported region is offered and the database still checks the choice.
 */

import { useQuery } from '@tanstack/react-query';

import type { RegionCode } from '@/domain/gardens/gardenLocation';
import { coveredRegionsQuery } from '@/features/gardens/api/queries';

/** The covered regions once read; `none` when it is known that no region is covered. */
export type CoveredRegions = { readonly regions: readonly RegionCode[] | undefined; readonly none: boolean };

export function useCoveredRegions(): CoveredRegions {
  const { data } = useQuery(coveredRegionsQuery);
  return { regions: data, none: data?.length === 0 };
}
