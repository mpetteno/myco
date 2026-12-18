/*
 * The gardens area's queries. Everything loaded for one garden is kept under its key, so a
 * garden opened again can drop it all at once. The regions a garden may be in are kept under a
 * catalogue key: they come with the catalogue's planting calendars, and every catalogue save or
 * import reads the catalogue keys again. See docs/architecture.md, "Loaded data".
 */

import type { RegionCode } from '@/domain/gardens/gardenLocation';
import type { Query } from '@/shared/types/query';

import { loadCoveredRegions } from './gardenRepository';

/** The regions the planting calendar covers. */
export const coveredRegionsQuery: Query<RegionCode[]> = {
  queryKey: ['catalogue', 'coverage'],
  queryFn: loadCoveredRegions,
};

/** The key every query of one garden's data starts with. */
export const gardenKey = (gardenId: string) => ['garden', gardenId] as const;
