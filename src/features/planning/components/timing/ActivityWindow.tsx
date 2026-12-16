import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { formatPlanningRange } from '@/domain/advice/activityTiming';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

// Why a crop has no window in the coming year.
const emptyCropWindowKeys = {
  unavailable: 'planning.calendarUnavailable',
  unknown: 'planning.calendarUnknown',
  known: 'planning.nextYearEmpty',
} satisfies Record<ActivityTiming['crops'][number]['status'], TranslationKey>;

export function ActivityWindow({ timing, details = false }: { timing: ActivityTiming; details?: boolean }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (timing.regional)
    return <p className="text-sm">{t('planning.window', { range: formatPlanningRange(locale, timing.regional) })}</p>;
  if (!details) return <p className="text-sm">{t(missingWindowKey(timing))}</p>;
  return (
    <div className="space-y-2 text-sm">
      <ActivityWindow timing={timing} />
      {timing.crops.length > 1 && (
        <ul className="space-y-1">
          {timing.crops.map(({ crop: plant, status, windows }) => (
            <li key={plantSelectionKey(plant)}>
              {display.plant(plant)} ·{' '}
              {windows.length
                ? windows.map((range) => formatPlanningRange(locale, range)).join(' · ')
                : t(emptyCropWindowKeys[status])}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Why the activity has no regional window.
function missingWindowKey(timing: ActivityTiming): TranslationKey {
  if (timing.issue === 'noSharedWindow') return 'planning.noSharedWindow';
  if (timing.crops.length > 1) return 'planning.incompleteWindow';
  return timing.crops[0]?.status === 'unavailable' ? 'planning.calendarUnavailable' : 'planning.calendarUnknown';
}
