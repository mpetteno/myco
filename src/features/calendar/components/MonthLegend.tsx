import type { DayMarker } from '@/features/calendar/types/monthGrid';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

/** The legend of a grid that shows work: what the colours of the dots mean, and the harvest mark and the marked day when the grid has them. */
export function MonthLegend({ harvest = false, marker }: { harvest?: boolean; marker?: DayMarker }) {
  const { t } = useI18n();
  return (
    <>
      <Hint>{t('calendar.legend')}</Hint>
      {harvest && (
        <Hint>
          <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">
            ◆{' '}
          </span>
          {t('harvest.title')}
        </Hint>
      )}
      {marker && (
        <Hint>
          <span className="text-green-800 dark:text-green-300" aria-hidden="true">
            {marker.symbol}{' '}
          </span>
          {marker.label}
        </Hint>
      )}
    </>
  );
}
