/*
 * The seed mixtures with the plant catalogue they name, each read through its shared query, as a
 * section shows them (useCatalogueSection). See docs/catalogues.md, "Seed mixtures".
 */

import { useQuery } from '@tanstack/react-query';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { plantsQuery, seedMixturesQuery } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';

/** The mixtures and the plant catalogue whose crops they hold. */
export type MixturesAndPlants = { readonly catalogue: Catalogue; readonly mixtures: readonly SeedMixture[] };

/** The mixtures and their plant catalogue; `onReset` runs before each reload the section asks for. */
export function useSeedMixtures(onReset: () => void): CatalogueSectionLoad<MixturesAndPlants> {
  const plants = useQuery(plantsQuery);
  const mixtures = useQuery(seedMixturesQuery);
  const data = plants.data && mixtures.data ? { catalogue: plants.data, mixtures: mixtures.data } : undefined;
  const read = { data, error: plants.error ?? mixtures.error, isFetching: plants.isFetching || mixtures.isFetching };
  return useCatalogueSection(read, onReset);
}
