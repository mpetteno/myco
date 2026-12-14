import type { CalendarSection } from '@/features/catalogue/reference/types/growingCalendar';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { outlinedCard } from '@/shared/ui/classNames';

type Props = {
  onOpen: (section: CalendarSection) => void;
};

export function CalendarSettings({ onOpen }: Props) {
  const { t } = useI18n();
  return (
    <details className={outlinedCard}>
      <summary className="min-h-11 cursor-pointer text-sm font-medium">{t('seasonal.settings')}</summary>
      <div className="space-y-2 pt-2">
        <Button variant="secondary" onClick={() => onOpen('calendar_profiles')}>
          {t('translation.calendars')}
        </Button>
        <Button variant="secondary" onClick={() => onOpen('calendar_coverage')}>
          {t('seasonal.coverage')}
        </Button>
      </div>
    </details>
  );
}
