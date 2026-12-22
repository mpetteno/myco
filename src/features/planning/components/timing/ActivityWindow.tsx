import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { plantSelectionKey } from '@/domain/layout/cropSnapshot';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDayRange } from '@/shared/units/days';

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
    return (
      <p className="text-sm">
        {t('planning.window', { range: formatDayRange(timing.regional.start, timing.regional.end, locale) })}
      </p>
    );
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
                ? windows.map((range) => formatDayRange(range.start, range.end, locale)).join(' · ')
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
