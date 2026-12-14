import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { primaryMoonPhases, moonPhaseLabels } from '@/domain/advice/moonCalendar';
import { phaseSymbols } from '@/features/planning/utils/moonSymbols';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** What the colours and moon symbols of an activity's calendar mean. */
export function CalendarLegend({ timing }: { timing?: ActivityTiming }) {
  const { t } = useI18n();
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
      {!!timing?.recommended.length && (
        <li>
          <span
            aria-hidden="true"
            className="mr-1 inline-block size-2.5 rounded-xs border border-blue-500 bg-blue-100 dark:border-blue-400 dark:bg-blue-950"
          />
          {t('planning.possibleDays')}
        </li>
      )}
      {timing?.suggestedDay && (
        <li>
          <span aria-hidden="true" className="mr-1 inline-block size-2.5 rounded-xs bg-green-300 dark:bg-green-700" />
          {t('planning.suggestedDays')}
        </li>
      )}
      {timing?.regional && (
        <li>
          <span aria-hidden="true" className="mr-1 inline-block size-2.5 rounded-xs border border-stone-400" />
          {t('planning.regionalDays')}
        </li>
      )}
      {primaryMoonPhases.map((phase) => (
        <li key={phase}>
          <span aria-hidden="true">{phaseSymbols[phase]} </span>
          {t(moonPhaseLabels[phase])}
        </li>
      ))}
    </ul>
  );
}
