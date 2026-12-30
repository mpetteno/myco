/* How the catalogue page names the list of one of its sections, on Back and on the button that shows the list. */

import { catalogueSection } from '@/features/catalogue/utils/catalogueSections';
import type { CatalogueSectionId } from '@/features/catalogue/utils/catalogueSections';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The words for the list of a section, as "List of crops". */
export function useListLabel(): (section: CatalogueSectionId) => string {
  const { t, locale } = useI18n();
  return (section) => t('catalogue.listOf', { name: t(catalogueSection(section).label).toLocaleLowerCase(locale) });
}
