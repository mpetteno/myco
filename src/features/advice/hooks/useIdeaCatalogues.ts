/*
 * The plant catalogue and the seed mixtures the crop ideas of an area choose from, each read
 * through its shared query. See docs/suggestions.md.
 */

import { useQuery } from '@tanstack/react-query';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { plantCatalogueQuery, seedMixturesQuery } from '@/features/catalogue/api/queries';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';

/** The two catalogues as read so far, why a read failed, and the way to read again. */
export type IdeaCatalogues = {
  readonly catalogue: PlantCatalogue | null;
  readonly mixtures: readonly SeedMixture[];
  /** A read runs. */
  readonly loading: boolean;
  /** The failure keeps its kind (no access, no connection) as the catalogue words it. */
  readonly error: DataError | null;
  readonly retry: () => void;
};

const noMixtures: readonly SeedMixture[] = [];

export function useIdeaCatalogues(): IdeaCatalogues {
  const plantCatalogue = useQuery(plantCatalogueQuery);
  const mixtures = useQuery(seedMixturesQuery);
  const loading = plantCatalogue.isFetching || mixtures.isFetching;
  const problem = plantCatalogue.error ?? mixtures.error;
  return {
    catalogue: plantCatalogue.data ?? null,
    mixtures: mixtures.data ?? noMixtures,
    loading,
    error: problem && !loading ? toDataError(problem) : null,
    retry: () => {
      void plantCatalogue.refetch();
      void mixtures.refetch();
    },
  };
}
