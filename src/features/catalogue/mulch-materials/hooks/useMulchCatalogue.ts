/*
 * The mulch catalogue for the Mulch materials section, read through the shared query.
 * See docs/mulch.md.
 */

import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import { mulchQuery } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';

/** The mulch catalogue; `onReset` runs before each reload the section asks for. */
export const useMulchCatalogue = (onReset: () => void): CatalogueSectionLoad<MulchCatalogue> =>
  useCatalogueSection(mulchQuery, onReset);
