/*
 * The reference catalogue for the sections the shared reference editor edits, read with the
 * plants. See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';

/** The reference catalogue; `onReset` runs before each reload the section asks for. */
export function useReferenceCatalogue(onReset: () => void): CatalogueSectionLoad<ReferenceTablesWithCrops> {
  const read = useWithPlantCatalogue(referenceRead);
  return useCatalogueSection(read, onReset);
}
