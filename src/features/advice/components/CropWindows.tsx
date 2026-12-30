import { plantingActivityLabels } from '@/domain/advice/activityTiming';
import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import { ideaWindows } from '@/features/advice/utils/ideaWindows';
import type { WindowContext } from '@/features/advice/utils/ideaWindows';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { formatDayRange } from '@/shared/units/days';

export function CropWindows({ candidate, ...context }: WindowContext & { candidate: PlantingSuggestion }) {
  const { t, locale } = useI18n();
  const { windows, noShared } = ideaWindows(candidate, context);
  if (!windows.length) {
    if (noShared) return <Hint>{t('planning.noSharedWindow')}</Hint>;
    return (
      <Hint>{t(candidate.season === 'unavailable' ? 'planning.calendarUnavailable' : 'planning.calendarUnknown')}</Hint>
    );
  }
  return (
    <ul className="space-y-1 text-xs">
      {windows.map(({ key, activity, range }) => (
        <li key={key}>
          <span className="font-medium">{t(plantingActivityLabels[activity])}</span> ·{' '}
          {formatDayRange(range.start, range.end, locale)}
        </li>
      ))}
    </ul>
  );
}
