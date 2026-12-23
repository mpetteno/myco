/*
 * The mulch catalogue for the Mulch materials section, read with the plants.
 * See docs/mulch.md.
 */

import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import { mulchRead } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';

/** The mulch catalogue; `onReset` runs before each reload the section asks for. */
export function useMulchCatalogue(onReset: () => void): CatalogueSectionLoad<MulchCatalogue> {
  const read = useWithPlantCatalogue(mulchRead);
  return useCatalogueSection(read, onReset);
}
