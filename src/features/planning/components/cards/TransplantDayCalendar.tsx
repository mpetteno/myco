import { DayLegend } from '@/features/calendar/components/DayLegend';
import { MonthDays } from '@/features/calendar/components/MonthDays';
import { MonthGrid } from '@/features/calendar/components/MonthGrid';
import { MonthSteps } from '@/features/calendar/components/MonthSteps';
import { GroupWide } from '@/features/planning/components/timing/GroupWide';
import { useShownMonth } from '@/features/planning/hooks/useShownMonth';
import type { TransplantCalendar } from '@/features/planning/types/transplantDays';
import { adviceLegend, dayAdvice, toneLabels } from '@/features/planning/utils/dayAdvice';
import { statusLabels } from '@/features/planning/utils/statusLabels';
import { dayCount, dayMark, statusMarks } from '@/features/planning/utils/transplantDayStatus';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { entriesByDate, formatDay, monthOf } from '@/shared/units/days';

/** The month grid of a transplant card: each day shows its transplants' mark and plant count. */
export function TransplantDayCalendar({ calendar, disabled }: { calendar: TransplantCalendar; disabled: boolean }) {
  const { t, locale } = useI18n();
  const { today, day, onDay, dates, timing } = calendar;
  const { month, showMonth } = useShownMonth(day, timing?.suggestedDay || today);
  const byDate = entriesByDate(dates);
  return (
    <GroupWide>
      <MonthGrid inSection compact month={month} disabled={disabled}>
        <MonthSteps
          onMonth={showMonth}
          onToday={() => {
            showMonth(monthOf(today));
            onDay(today);
          }}
        />
        <MonthDays
          day={day}
          onDay={onDay}
          decorate={(date) => {
            const batches = byDate.get(date) ?? [];
            const tone = dayAdvice(date, timing);
            return {
              tone,
              label: [
                formatDay(date, locale),
                ...(tone ? [t(toneLabels[tone])] : []),
                ...batches.map((entry) => `${t(statusLabels[entry.status])} · ${dayCount(entry)}`),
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
        <DayLegend
          entries={[
            ...adviceLegend(timing, t),
            ...statusMarks.map(([status, symbol]) => ({ symbol, label: t(statusLabels[status]) })),
          ]}
        />
      </MonthGrid>
    </GroupWide>
  );
}
