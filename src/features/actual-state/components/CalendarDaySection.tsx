import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { ListedRecord } from '@/domain/records/records';
import type {
  CalendarNavigation,
  CalendarPanelState,
  HistoryStart,
} from '@/features/actual-state/types/gardenCalendar';
import { MonthDays } from '@/features/calendar/components/MonthDays';
import { MonthGrid } from '@/features/calendar/components/MonthGrid';
import { MonthLegend } from '@/features/calendar/components/MonthLegend';
import { RecordSteps } from '@/features/calendar/components/RecordSteps';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';
import { FIRST_DAY, LAST_DAY, monthOf } from '@/shared/units/days';

// The records just before and after the one shown, to step through the history.
type AdjacentRecords = { previous?: ListedRecord; next?: ListedRecord };

type Props = {
  day: string;
  /** The filtered activities, marked on their days. */
  entries: readonly CalendarEntry[];
  marker?: HistoryStart;
  adjacent: AdjacentRecords;
  status: CalendarPanelState;
  navigation: CalendarNavigation;
};

/** The day shown, as a date field and on its month. */
export function CalendarDaySection({ day, entries, marker, adjacent, status, navigation }: Props) {
  const { t } = useI18n();
  const { previous, next } = adjacent;
  const { onDay, onRecord } = navigation;
  return (
    <section aria-label={t('common.date')} className="space-y-2">
      <div className="flex items-center gap-1">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t('common.date')}</span>
          <input
            aria-label={t('common.date')}
            type="date"
            min={FIRST_DAY}
            max={LAST_DAY}
            value={day}
            disabled={status.busy}
            onChange={(event) => onDay(event.target.value)}
            className={`${plainInput} dark:[color-scheme:dark]`}
          />
        </label>
      </div>
      <MonthGrid inSection compact month={monthOf(day)} disabled={status.busy || !status.historyReady}>
        <RecordSteps onPrevious={previous && (() => onRecord(previous))} onNext={next && (() => onRecord(next))} />
        <MonthDays day={day} entries={entries} marker={marker} onDay={onDay} />
        <MonthLegend marker={marker} />
      </MonthGrid>
    </section>
  );
}
