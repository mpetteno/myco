import { useState } from 'react';
import type { Ref } from 'react';

import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { isRecommendedDay, isRegionalDay } from '@/domain/advice/activityTiming';
import { moonPhaseLabels, moonPhaseOn } from '@/domain/advice/moonCalendar';
import { MonthDays } from '@/features/calendar/components/MonthDays';
import { MonthSteps } from '@/features/calendar/components/MonthSteps';
import { WorkMonthGrid } from '@/features/calendar/components/WorkMonthGrid';
import { phaseSymbols } from '@/features/planning/utils/moonSymbols';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay, monthOf } from '@/shared/units/days';

import { CalendarLegend } from './CalendarLegend';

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
    <details className="space-y-2" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary ref={summaryRef} className="min-h-11 cursor-pointer content-center text-sm font-medium">
        {label ?? t('timeline.calendar')}
      </summary>
      {open && (
        <WorkMonthGrid month={month} minDay={minDay}>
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
          <CalendarLegend timing={timing} />
        </WorkMonthGrid>
      )}
    </details>
  );
}

// How a day of the grid looks and reads: possible, suggested, regional, and its moon phase.
function decorateDay(
  day: string,
  timing: ActivityTiming | undefined,
  { t, locale }: { t: Translator; locale: string },
) {
  const phase = moonPhaseOn(day);
  const possible = timing && isRecommendedDay(timing, day);
  const recommended = day === timing?.suggestedDay;
  const regional = timing && isRegionalDay(timing, day);
  return {
    label: [
      formatDay(day, locale),
      possible ? t('planning.possibleDays') : '',
      recommended ? t('planning.suggestedDays') : '',
      regional && !possible && !recommended ? t('planning.regionalDays') : '',
      phase ? t(moonPhaseLabels[phase]) : '',
    ]
      .filter(Boolean)
      .join(' · '),
    tone: dayTone(recommended, regional && !possible),
    possible,
    badge: phase ? phaseSymbols[phase] : undefined,
  };
}

function dayTone(recommended: boolean, regionalOnly: boolean | undefined): 'recommended' | 'regional' | undefined {
  if (recommended) return 'recommended';
  return regionalOnly ? 'regional' : undefined;
}
