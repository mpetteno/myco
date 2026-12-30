/*
 * The seed mixtures with the plant catalogue they name, each read through its shared query, as a
 * section shows them (useCatalogueSection). See docs/catalogues.md, "Seed mixtures".
 */

import { useQuery } from '@tanstack/react-query';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { plantCatalogueQuery, seedMixturesQuery } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';

/** The mixtures and the plant catalogue whose crops they hold. */
export type MixturesWithCatalogue = { readonly catalogue: PlantCatalogue; readonly mixtures: readonly SeedMixture[] };

/** The mixtures and their plant catalogue; `onReset` runs before each reload the section asks for. */
export function useSeedMixtures(onReset: () => void): CatalogueSectionLoad<MixturesWithCatalogue> {
  const plantCatalogue = useQuery(plantCatalogueQuery);
  const mixtures = useQuery(seedMixturesQuery);
  const data =
    plantCatalogue.data && mixtures.data ? { catalogue: plantCatalogue.data, mixtures: mixtures.data } : undefined;
  const read = {
    data,
    error: plantCatalogue.error ?? mixtures.error,
    isFetching: plantCatalogue.isFetching || mixtures.isFetching,
  };
  return useCatalogueSection(read, onReset);
}
