/*
 * The gardens area's queries. Everything loaded for one garden is kept under its key, so a
 * garden opened again can drop it all at once. The regions a garden may be in are kept under a
 * catalogue key: they come with the catalogue's planting calendars, and every catalogue save or
 * import reads the catalogue keys again. The people a garden is shared with are kept under the
 * garden. See docs/architecture.md, "Loaded data".
 */

import type { RegionCode } from '@/domain/gardens/gardenLocation';
import type { Query } from '@/shared/types/query';

import { loadCoveredRegions } from './gardenRepository';
import { listGardenMembers } from './sharingRepository';
import type { GardenMember } from './sharingRepository';

/** The regions the planting calendar covers. */
export const coveredRegionsQuery: Query<RegionCode[]> = {
  queryKey: ['catalogue', 'coverage'],
  queryFn: loadCoveredRegions,
};

/** The key every query of one garden's data starts with. */
export const gardenKey = (gardenId: string) => ['garden', gardenId] as const;

/** The key of the editors a garden is shared with. */
export const membersKey = (gardenId: string) => ['garden', gardenId, 'members'] as const;

/** The editors a garden is shared with; only its owner may read them. */
export const membersQuery = (gardenId: string): Query<GardenMember[]> => ({
  queryKey: membersKey(gardenId),
  queryFn: () => listGardenMembers(gardenId),
});
