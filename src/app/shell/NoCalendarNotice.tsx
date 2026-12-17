import { CatalogueImportOffer } from '@/features/catalogue/transfer/components/CatalogueImportOffer';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

/**
 * Shown in place of a way to create a garden while no region has a planting calendar: why no
 * garden can be created, and what can be done about it.
 */
export function NoCalendarNotice() {
  const { t } = useI18n();
  return (
    <>
      <Hint size="sm">{t('location.noCoverage')}</Hint>
      <CatalogueImportOffer />
    </>
  );
}
