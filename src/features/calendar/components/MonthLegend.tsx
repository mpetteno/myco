import type { DayMarker } from '@/features/calendar/types/monthGrid';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

type Props = { harvest?: boolean; care?: boolean; marker?: DayMarker };

/**
 * The legend of a grid that shows work: what the colours of the dots mean, and the marks of the
 * care to do, of the harvest and of the marked day when the grid has them.
 */
export function MonthLegend({ harvest = false, care = false, marker }: Props) {
  const { t } = useI18n();
  return (
    <>
      <Hint>{t('calendar.legend')}</Hint>
      {care && (
        <Hint>
          <span className="text-sky-700 dark:text-sky-300" aria-hidden="true">
            ✚{' '}
          </span>
          {t('care.due')}
        </Hint>
      )}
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
