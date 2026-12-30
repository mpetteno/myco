import { useState } from 'react';
import type { ReactNode } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { monthGridDates } from '@/domain/calendar/calendarMonth';
import { useMonthGrid } from '@/features/calendar/hooks/monthGridContext';
import type { DayDecoration, DayGrid, DayMarker } from '@/features/calendar/types/monthGrid';
import { gridFocusDay } from '@/features/calendar/utils/monthDays';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { utcDay } from '@/shared/units/days';

import { MonthDay } from './MonthDay';

type Props = {
  /** The chosen day. */
  day: string;
  onDay: (day: string) => void;
  /** The work whose status the days show as dots. */
  entries?: readonly CalendarEntry[];
  /** A day's label and look, where the grid is used to choose a date. */
  decorate?: (day: string) => DayDecoration;
  /** What a day shows under its number. With it every day keeps room for it. */
  renderContent?: (day: string) => ReactNode;
  marker?: DayMarker;
  harvestCounts?: ReadonlyMap<string, number>;
  /** How many cares are to do on each day. */
  careCounts?: ReadonlyMap<string, number>;
};

const noEntries: readonly CalendarEntry[] = [];

/** The days of a month grid, under the names of the weekdays. Placed inside a `MonthGrid`. */
export function MonthDays(props: Props) {
  const { day, onDay, entries = noEntries, decorate, renderContent, marker, harvestCounts, careCounts } = props;
  const { t } = useI18n();
  const { month, minDay, disabled, compact } = useMonthGrid();
  const [focus, setFocus] = useState<{ month: string; day: string }>();
  const grid: DayGrid = {
    month,
    day,
    focusDay: gridFocusDay(focus, month, day, minDay),
    disabled,
    compact,
    minDay,
    decorate,
    renderContent,
    marker,
    harvestCounts,
    careCounts,
    onFocus: (key) => setFocus({ month, day: key }),
    onDay,
  };
  return (
    // On a phone the days reach the two sides of the month's frame, 2 px apart: a day is then 44 px wide
    // from a window of 360 px up. Under that the days touch and the month scrolls sideways.
    <div className="max-[360px]:overflow-x-auto max-sm:-mx-3">
      <div className="space-y-2 max-[360px]:min-w-77">
        <div className="grid grid-cols-7 gap-1 text-center text-xs whitespace-nowrap text-stone-600 max-[360px]:gap-0 min-[360px]:max-sm:gap-x-0.5 dark:text-stone-400">
          {t('calendar.weekdays')
            .split(',')
            .map((value) => (
              <span key={value}>{value}</span>
            ))}
        </div>
        <div className="grid grid-cols-7 gap-1 max-[360px]:gap-0 min-[360px]:max-sm:gap-x-0.5">
          {monthGridDates(month).map((date, index) => (
            <MonthDay
              key={utcDay(date)}
              date={date}
              index={index}
              items={entries.filter((entry) => entry.date === utcDay(date))}
              grid={grid}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
