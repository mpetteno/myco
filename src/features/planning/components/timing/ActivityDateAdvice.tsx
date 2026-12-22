import { useRef } from 'react';

import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { moonPhaseForDay, moonPhaseLabels } from '@/domain/advice/moonCalendar';
import type { SeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { useShownMonth } from '@/features/planning/hooks/useShownMonth';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ErrorText } from '@/shared/ui/ErrorText';
import { monthOf } from '@/shared/units/days';

import { ActivityCalendar } from './ActivityCalendar';
import type { CalendarLimits } from './ActivityCalendar';
import { ActivityTimingNotes } from './ActivityTimingNotes';
import { ActivityWindow } from './ActivityWindow';
import { DateChoice } from './DateChoice';

type Props = {
  timing?: ActivityTiming;
  date: string;
  today: string;
  onDate: (day: string) => void;
  missingDate?: boolean;
  constraint?: SeedbedActivityType;
  outside?: boolean;
  calendar?: CalendarLimits;
};

export function ActivityDateAdvice({
  timing,
  date,
  today,
  onDate,
  missingDate = false,
  constraint,
  outside = false,
  calendar = {},
}: Props) {
  const { t } = useI18n();
  const calendarSummary = useRef<HTMLElement>(null);
  const suggestedDay = timing?.suggestedDay;
  const { month: preferredMonth, showMonth } = useShownMonth(date, suggestedDay || timing?.regional?.start || today);
  const minMonth = calendar.minDay && monthOf(calendar.minDay);
  const shown = minMonth && preferredMonth < minMonth ? minMonth : preferredMonth;
  const selectedPhase = moonPhaseForDay(date);
  return (
    <div className="space-y-2">
      {timing && (timing.regional || timing.crops.length > 0) && <ActivityWindow timing={timing} details />}
      {timing && <ActivityTimingNotes timing={timing} activity={constraint} />}
      <DateChoice
        suggestedDay={suggestedDay}
        date={date}
        onSuggested={(day) => {
          onDate(day);
          showMonth(monthOf(day));
        }}
        onClear={() => {
          onDate('');
          calendarSummary.current?.focus();
        }}
      />
      {outside && (
        <p role="status" className="text-sm text-amber-800 dark:text-amber-300">
          {t('planning.transplantDateOutside')}
        </p>
      )}
      {missingDate && <ErrorText role="alert">{t('planning.calendarDateRequired')}</ErrorText>}
      <p aria-live="polite" aria-atomic="true" className="text-sm empty:sr-only">
        {date &&
          (selectedPhase
            ? t('planning.selectedMoonPhase', { phase: t(moonPhaseLabels[selectedPhase]) })
            : t('planning.selectedMoonUnavailable'))}
      </p>
      <ActivityCalendar
        timing={timing}
        date={date}
        today={today}
        month={shown}
        limits={calendar}
        onMonth={showMonth}
        onDate={onDate}
        summaryRef={calendarSummary}
      />
    </div>
  );
}
