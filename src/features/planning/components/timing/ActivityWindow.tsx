import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { formatPlanningRange } from '@/domain/advice/activityTiming';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function ActivityWindow({ timing, details = false }: { timing: ActivityTiming; details?: boolean }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (timing.regional)
    return <p className="text-sm">{t('planning.window', { range: formatPlanningRange(locale, timing.regional) })}</p>;
  if (!details)
    return (
      <p className="text-sm">
        {t(
          timing.issue === 'noSharedWindow'
            ? 'planning.noSharedWindow'
            : timing.crops.length > 1
              ? 'planning.incompleteWindow'
              : timing.crops[0]?.status === 'unavailable'
                ? 'planning.calendarUnavailable'
                : 'planning.calendarUnknown',
        )}
      </p>
    );
  return (
    <div className="space-y-2 text-sm">
      <ActivityWindow timing={timing} />
      {timing.crops.length > 1 && (
        <ul className="space-y-1">
          {timing.crops.map(({ plant, status, windows }) => (
            <li key={plantSelectionKey(plant)}>
              {display.plant(plant)} ·{' '}
              {windows.length
                ? windows.map((range) => formatPlanningRange(locale, range)).join(' · ')
                : t(
                    status === 'unavailable'
                      ? 'planning.calendarUnavailable'
                      : status === 'unknown'
                        ? 'planning.calendarUnknown'
                        : 'planning.nextYearEmpty',
                  )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
