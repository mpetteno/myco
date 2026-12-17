import { useState } from 'react';

import { isRecommendedDay } from '@/domain/advice/activityTiming';
import { MonthDays } from '@/features/calendar/components/MonthDays';
import { MonthSteps } from '@/features/calendar/components/MonthSteps';
import { WorkMonthGrid } from '@/features/calendar/components/WorkMonthGrid';
import type { TransplantCalendar } from '@/features/planning/types/transplantDays';
import { dayCount, dayMark, daysByDate, dayStatus } from '@/features/planning/utils/transplantDays';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { formatDay, monthOf } from '@/shared/units/days';

/** The month grid of a transplant card: each day shows its transplants' mark and plant count. */
export function TransplantDayCalendar({ calendar, disabled }: { calendar: TransplantCalendar; disabled: boolean }) {
  const { t, locale } = useI18n();
  const { today, day, onDay, dates, timing } = calendar;
  const [shown, showMonth] = useState<{ day: string; month: string }>();
  const month = shown?.day === day ? shown.month : monthOf(day || timing?.suggestedDay || today);
  const byDate = daysByDate(dates);
  return (
    <WorkMonthGrid compact month={month} disabled={disabled}>
      <MonthSteps
        onMonth={(month) => showMonth({ day, month })}
        onToday={() => {
          showMonth({ day: today, month: monthOf(today) });
          onDay(today);
        }}
      />
      <MonthDays
        day={day}
        onDay={onDay}
        decorate={(date) => {
          const batches = byDate.get(date) ?? [];
          const tone = timing && isRecommendedDay(timing, date) ? ('recommended' as const) : undefined;
          return {
            tone,
            label: [
              formatDay(date, locale),
              ...(tone ? [t('planning.possibleDays')] : []),
              ...batches.map((entry) => `${t(dayStatus(entry.status))} · ${dayCount(entry)}`),
            ].join('. '),
          };
        }}
        renderContent={(date) => {
          const entries = byDate.get(date) ?? [];
          if (!entries.length) return null;
          const count = entries.reduce((sum, entry) => sum + dayCount(entry), 0);
          return (
            <span aria-hidden="true" className="block text-center text-xs">
              {dayMark(entries)} {count}
            </span>
          );
        }}
      />
      <Hint>
        ○ {t('timeline.calendarDraftSelection')} · ● {t('timeline.activityScheduled')} · ✓ {t('timeline.completed')}
      </Hint>
    </WorkMonthGrid>
  );
}
