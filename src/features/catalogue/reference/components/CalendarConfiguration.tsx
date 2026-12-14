import type { CalendarSection } from '@/features/catalogue/reference/types/growingCalendar';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { PageBackLabel } from '@/shared/navigation/PageBackLabel';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';
import { BackButton } from '@/shared/ui/BackButton';

import { ReferenceCataloguePanel } from './ReferenceCataloguePanel';

type Props = {
  userId: string;
  section: CalendarSection;
  onBack: () => void;
};

export function CalendarConfiguration({ userId, section, onBack }: Props) {
  const { t } = useI18n();
  const back = useGuardedBack(onBack);
  const inHeader = usePageBackAction({ label: t('calendar.backSeasonal'), onClick: back }, -1);
  const title = section === 'calendar_profiles' ? t('translation.calendars') : t('seasonal.coverage');
  return (
    <div className="space-y-4">
      {!inHeader && <BackButton showLabel label={t('calendar.backSeasonal')} onClick={back} />}
      <h2 className="text-lg font-semibold">{title}</h2>
      <PageBackLabel label={t(section === 'calendar_profiles' ? 'seasonal.backProfiles' : 'seasonal.backCoverage')}>
        <ReferenceCataloguePanel userId={userId} section={section} />
      </PageBackLabel>
    </div>
  );
}
