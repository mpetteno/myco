import { useState } from 'react';
import type { Ref } from 'react';

import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { moonPhaseLabels, moonPhaseOn, primaryMoonPhases } from '@/domain/advice/moonCalendar';
import { DayLegend } from '@/features/calendar/components/DayLegend';
import { MonthDays } from '@/features/calendar/components/MonthDays';
import { MonthGrid } from '@/features/calendar/components/MonthGrid';
import { MonthSteps } from '@/features/calendar/components/MonthSteps';
import { adviceLegend, dayAdvice, toneLabels } from '@/features/planning/utils/dayAdvice';
import { phaseSymbols } from '@/features/planning/utils/moonSymbols';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';
import { formatDay, monthOf } from '@/shared/units/days';

import { GroupWide } from './GroupWide';

/** The calendar's heading and the first day it allows. */
export type CalendarLimits = { label?: string; minDay?: string };

type Props = {
  timing?: ActivityTiming;
  date: string;
  today: string;
  /** The month shown. */
  month: string;
  limits: CalendarLimits;
  onMonth: (month: string) => void;
  onDate: (day: string) => void;
  summaryRef: Ref<HTMLElement>;
};

/** The month grid where an activity's date is picked, with its possible, suggested and regional days. */
export function ActivityCalendar({ timing, date, today, month, limits, onMonth, onDate, summaryRef }: Props) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(true);
  const { label, minDay } = limits;
  return (
    <Disclosure
      inline
      summaryRef={summaryRef}
      className="space-y-2"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      title={label ?? t('calendar.title')}
    >
      {open && (
        <GroupWide>
          <MonthGrid inSection month={month} minDay={minDay}>
            {/* Today is offered only while it can be chosen. */}
            <MonthSteps
              onMonth={onMonth}
              onToday={!minDay || today >= minDay ? () => onMonth(monthOf(today)) : undefined}
            />
            <MonthDays
              day={date}
              decorate={(day) => decorateDay(day, timing, { t, locale })}
              onDay={(day) => {
                onMonth(monthOf(day));
                onDate(day);
              }}
            />
            <DayLegend
              entries={[
                ...adviceLegend(timing, t),
                ...primaryMoonPhases.map((phase) => ({
                  symbol: phaseSymbols[phase],
                  label: t(moonPhaseLabels[phase]),
                })),
              ]}
            />
          </MonthGrid>
        </GroupWide>
      )}
    </Disclosure>
  );
}

// How a day of the grid looks and reads: what the advice says of it, and its moon phase.
function decorateDay(
  day: string,
  timing: ActivityTiming | undefined,
  { t, locale }: { t: Translator; locale: string },
) {
  const phase = moonPhaseOn(day);
  const tone = dayAdvice(day, timing);
  return {
    label: [formatDay(day, locale), tone && t(toneLabels[tone]), phase && t(moonPhaseLabels[phase])]
      .filter(Boolean)
      .join(' · '),
    tone,
    badge: phase ? phaseSymbols[phase] : undefined,
  };
}
