/*
 * The crops and cultivars the crop field offers, named and sorted in the person's language and
 * narrowed to what is typed. See docs/catalogues.md, "Linked browsing".
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { cropChoices, matchingChoices } from '@/features/catalogue/plants/utils/cropChoices';
import type { CropChoice } from '@/features/catalogue/plants/utils/cropChoices';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The crops and cultivars that match `query`, worked out only while the list is `open`. */
export function useCropChoices(catalogue: PlantCatalogue, open: boolean, query: string): readonly CropChoice[] {
  const { locale } = useI18n();
  const display = useCatalogueText();
  const all = open ? cropChoices(catalogue, display, locale) : [];
  return matchingChoices(all, query);
}
