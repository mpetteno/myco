/*
 * The reference catalogue for the sections the shared reference editor edits, read through the
 * shared query. See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { referenceQuery } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';

/** The reference catalogue; `onReset` runs before each reload the section asks for. */
export const useReferenceCatalogue = (onReset: () => void): CatalogueSectionLoad<ReferenceData> =>
  useCatalogueSection(referenceQuery, onReset);
