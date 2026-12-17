import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import type { CalendarNavigation, CalendarStatus, HistoryStart } from '@/features/actual-state/types/gardenCalendar';
import { WorkMonthGrid } from '@/features/calendar/components/WorkMonthGrid';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { FIRST_DAY, LAST_DAY, monthOf } from '@/shared/units/days';

// The records just before and after the one shown, to step through the history.
type AdjacentRecords = { previous?: WorkEvent; next?: WorkEvent };

type Props = {
  day: string;
  /** The filtered activities, marked on their days. */
  entries: readonly WorkEntry[];
  marker?: HistoryStart;
  adjacent: AdjacentRecords;
  status: CalendarStatus;
  navigation: CalendarNavigation;
};

/** The day shown, as a date field and on its month. */
export function CalendarDaySection({ day, entries, marker, adjacent, status, navigation }: Props) {
  const { t } = useI18n();
  const { previous, next } = adjacent;
  const { onDay, onRecord } = navigation;
  return (
    <section aria-label={t('timeline.date')} className="space-y-2">
      <div className="flex items-center gap-1">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t('timeline.date')}</span>
          <input
            aria-label={t('timeline.date')}
            type="date"
            min={FIRST_DAY}
            max={LAST_DAY}
            value={day}
            disabled={status.busy}
            onChange={(event) => onDay(event.target.value)}
            className="min-h-11 w-full min-w-0 rounded-lg border border-stone-300 bg-white px-2 text-sm dark:border-stone-700 dark:bg-stone-950 dark:[color-scheme:dark]"
          />
        </label>
      </div>
      <WorkMonthGrid
        month={monthOf(day)}
        day={day}
        entries={entries}
        navigation={{
          records: {
            previous: previous && (() => onRecord(previous)),
            next: next && (() => onRecord(next)),
          },
          onDay,
          onToday: navigation.onToday,
        }}
        days={{ marker }}
        display={{ compact: true, showToday: false, disabled: status.busy || !status.historyReady }}
      />
    </section>
  );
}
