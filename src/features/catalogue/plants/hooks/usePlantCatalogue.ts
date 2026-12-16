/*
 * The plant catalogue for the Families and Crops sections, read through the shared query.
 * See docs/catalogues.md.
 */

import type { Catalogue } from '@/domain/catalogue/catalogue';
import { plantsQuery } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';

/** The plant catalogue; `onReset` runs before each reload the section asks for. */
export const usePlantCatalogue = (onReset: () => void): CatalogueSectionLoad<Catalogue> =>
  useCatalogueSection(plantsQuery, onReset);
