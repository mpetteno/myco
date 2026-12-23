/*
 * The catalogues the bed editor's pickers offer: crops, seed mixtures and mulch materials, each
 * read through its shared query, so a second bed reads nothing. See docs/areas.md, "Editor".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { mulchRead, plantCatalogueQuery, reloadCatalogue, seedMixturesQuery } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';

/** The catalogues as read so far, whether a read is running, and why the last one failed. */
export type EditorReferences = {
  readonly catalogue: PlantCatalogue | null;
  readonly mixtures: readonly SeedMixture[];
  readonly mulchCatalogue: MulchCatalogue | null;
  readonly loading: boolean;
  readonly referenceError: DataError | null;
  readonly retry: () => void;
};

const noMixtures: readonly SeedMixture[] = [];

/**
 * Reads the catalogues, keeping what each part returned when another part fails. A failure is
 * named after the catalogue that failed; seed mixtures belong to the plant one. `retry` reads
 * the whole catalogue again, the reference data of the suggestions with it.
 */
export function useEditorReferences(): EditorReferences {
  const client = useQueryClient();
  const plantCatalogue = useQuery(plantCatalogueQuery);
  const mixtures = useQuery(seedMixturesQuery);
  const mulch = useWithPlantCatalogue(mulchRead);
  const parts = [plantCatalogue, mixtures, mulch];
  const loading = parts.some((part) => part.isFetching);
  const problem = plantCatalogue.error ?? mixtures.error ?? mulch.error;
  return {
    catalogue: plantCatalogue.data ?? null,
    mixtures: mixtures.data ?? noMixtures,
    mulchCatalogue: mulch.data ?? null,
    loading,
    referenceError: problem && !loading ? toDataError(problem) : null,
    // A read that fails again shows through the queries' error.
    retry: () => void reloadCatalogue(client).catch(() => undefined),
  };
}
