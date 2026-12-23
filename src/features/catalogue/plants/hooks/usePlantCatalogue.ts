/*
 * The plant catalogue for the Families and Crops sections, read through the shared query.
 * See docs/catalogues.md.
 */

import { useQuery } from '@tanstack/react-query';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { plantCatalogueQuery } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';

/** The plant catalogue; `onReset` runs before each reload the section asks for. */
export function usePlantCatalogue(onReset: () => void): CatalogueSectionLoad<PlantCatalogue> {
  const read = useQuery(plantCatalogueQuery);
  return useCatalogueSection(read, onReset);
}
