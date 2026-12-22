import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { GroundSummary } from '@/features/drafts/types/historyPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { GroundDetails } from './GroundDetails';

export function GroundDisclosure({ title, details }: { title: string; details: GroundSummary }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const cropNames = details.current.map(({ crop }) => display.plant(crop)).join(', ');
  const description = cropNames
    ? `${t('draftHistory.crops')} · ${cropNames}`
    : t(details.recorded ? 'draftHistory.noRecordedCrops' : 'draftHistory.noRecordedGround');
  return (
    <Disclosure title={title} description={description}>
      <GroundDetails details={details} bedScoped hideCurrent />
    </Disclosure>
  );
}
