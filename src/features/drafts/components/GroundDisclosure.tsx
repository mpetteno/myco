import type { GroundSummary } from '@/features/drafts/hooks/draftHistory';
import { useRecordedCropNames } from '@/features/drafts/hooks/useRecordedCropNames';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { GroundDetails } from './GroundDetails';

export function GroundDisclosure({ title, details }: { title: string; details: GroundSummary }) {
  const { t } = useI18n();
  const cropNames = useRecordedCropNames()(details);
  const description = cropNames
    ? `${t('draftHistory.crops')} · ${cropNames}`
    : t(details.recorded ? 'draftHistory.noRecordedCrops' : 'draftHistory.noRecordedGround');
  return (
    <Disclosure title={title} description={description}>
      <GroundDetails details={details} bedScoped hideCurrent />
    </Disclosure>
  );
}
