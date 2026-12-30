import { useId, useState } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type {
  CalendarNavigation,
  CalendarPanelState,
  HistoryStart,
} from '@/features/actual-state/types/gardenCalendar';
import { MonthDays } from '@/features/calendar/components/MonthDays';
import { MonthGrid } from '@/features/calendar/components/MonthGrid';
import { MonthLegend } from '@/features/calendar/components/MonthLegend';
import { MonthSteps } from '@/features/calendar/components/MonthSteps';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { DateField } from '@/shared/ui/DateField';
import { FIRST_DAY, LAST_DAY, monthOf } from '@/shared/units/days';

type Props = {
  day: string;
  /** The filtered activities, marked on their days. */
  entries: readonly CalendarEntry[];
  marker?: HistoryStart;
  status: CalendarPanelState;
  navigation: CalendarNavigation;
};

/** The day shown, as a date field and on its month. */
export function CalendarDaySection({ day, entries, marker, status, navigation }: Props) {
  const { t } = useI18n();
  const { onDay } = navigation;
  // The calendar can stand on a screen that is kept while another shows it too.
  const id = useId();
  // The month looked at, until another day is shown.
  const [browsed, setBrowsed] = useState({ day, month: monthOf(day) });
  const month = browsed.day === day ? browsed.month : monthOf(day);
  return (
    <section aria-label={t('common.date')} className="space-y-2">
      <DateField
        id={id}
        label={t('common.date')}
        labelHidden
        min={FIRST_DAY}
        max={LAST_DAY}
        value={day}
        disabled={status.busy}
        onDay={onDay}
      />
      <MonthGrid inSection compact month={month} disabled={status.busy || !status.historyReady}>
        <MonthSteps onMonth={(next) => setBrowsed({ day, month: next })} />
        <MonthDays day={day} entries={entries} marker={marker} onDay={onDay} />
        <MonthLegend marker={marker} />
      </MonthGrid>
    </section>
  );
}
