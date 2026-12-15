import { useState } from 'react';

import type { WorkEntry } from '@/domain/activities/workModel';
import { monthGridDates } from '@/domain/calendar/calendarMonth';
import { isoDay } from '@/domain/calendar/days';
import type {
  DayGrid,
  MonthGridDays,
  MonthGridDisplay,
  MonthGridNavigation,
} from '@/features/calendar/types/monthGrid';
import { gridFocusDay } from '@/features/calendar/utils/monthDays';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

import { MonthDay } from './MonthDay';
import { MonthHeader } from './MonthHeader';

type Props = {
  month: string;
  day: string;
  entries: readonly WorkEntry[];
  navigation: MonthGridNavigation;
  days?: MonthGridDays;
  display?: MonthGridDisplay;
};

export function WorkMonthGrid({ month, day, entries, navigation, days = {}, display = {} }: Props) {
  const { t } = useI18n();
  const [focus, setFocus] = useState<{ month: string; day: string }>();
  const grid: DayGrid = {
    month,
    day,
    focusDay: gridFocusDay(focus, month, day, days.minDay),
    keyboard: !!days.decorate || !!days.harvestCounts || !!navigation.records,
    disabled: display.disabled ?? false,
    compact: display.compact ?? false,
    days,
    onFocus: (key) => setFocus({ month, day: key }),
    onDay: navigation.onDay,
  };
  return (
    <section
      aria-label={t('timeline.month')}
      className="phone-month-grid space-y-2 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-900"
    >
      <MonthHeader month={month} navigation={navigation} display={display} minDay={days.minDay} />
      <div className="max-[359px]:-mx-3 max-[359px]:overflow-x-auto">
        <div className="space-y-2 max-[359px]:min-w-77">
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-stone-500 max-[359px]:gap-0">
            {t('timeline.weekdays')
              .split(',')
              .map((value) => (
                <span key={value}>{value}</span>
              ))}
          </div>
          <div className="grid grid-cols-7 gap-1 max-[359px]:gap-0">
            {monthGridDates(month).map((date, index) => (
              <MonthDay
                key={isoDay(date)}
                date={date}
                index={index}
                items={entries.filter((entry) => entry.date === isoDay(date))}
                grid={grid}
              />
            ))}
          </div>
        </div>
      </div>
      {display.legend ?? <Hint>{t('timeline.legend')}</Hint>}
      {!!days.harvestCounts?.size && (
        <Hint>
          <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">
            ◆{' '}
          </span>
          {t('harvest.title')}
        </Hint>
      )}
    </section>
  );
}
