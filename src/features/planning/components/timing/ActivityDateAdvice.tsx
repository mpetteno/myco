import { useState, useRef } from 'react';

import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { formatPlanningDay, isRecommendedDay, isRegionalDay } from '@/domain/advice/activityTiming';
import type { PrimaryMoonPhase } from '@/domain/advice/moonCalendar';
import { moonPhaseForDay, moonPhaseLabels, moonPhaseOn, primaryMoonPhases } from '@/domain/advice/moonCalendar';
import { monthOf } from '@/domain/calendar/days';
import type { SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { WorkMonthGrid } from '@/features/calendar/components/WorkMonthGrid';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

import { ActivityTimingNotes } from './ActivityTimingNotes';
import { ActivityWindow } from './ActivityWindow';

const phaseSymbols: Record<PrimaryMoonPhase, string> = { new: '○', firstQuarter: '◑', full: '●', lastQuarter: '◐' };

export function ActivityDateAdvice({
  timing,
  date,
  today,
  onDate,
  missingDate = false,
  constraint,
  outside = false,
  label,
  minDay,
}: {
  timing?: ActivityTiming;
  date: string;
  today: string;
  onDate: (day: string) => void;
  missingDate?: boolean;
  constraint?: SeedbedPlanType;
  outside?: boolean;
  label?: string;
  minDay?: string;
}) {
  const { t, locale } = useI18n();
  const [month, setMonth] = useState(() => (date ? monthOf(date) : undefined));
  const [open, setOpen] = useState(true);
  const calendarSummary = useRef<HTMLElement>(null);
  if (useChanged([date]) && date) setMonth(monthOf(date));
  const suggestedDay = timing?.suggestedDay;
  const recommendedLabel = t('planning.suggestedDays');
  const preferredMonth = month ?? monthOf(date || suggestedDay || timing?.regional?.start || today);
  const minMonth = minDay && monthOf(minDay);
  const shown = minMonth && preferredMonth < minMonth ? minMonth : preferredMonth;
  const selectedPhase = moonPhaseForDay(date);
  return (
    <div className="space-y-2">
      {timing && (timing.regional || timing.crops.length > 0) && <ActivityWindow timing={timing} details />}
      {timing && <ActivityTimingNotes timing={timing} activity={constraint} />}
      {(suggestedDay || date) && (
        <div className="flex flex-col items-start gap-x-4 gap-y-1 lg:@[30rem]/activity-card:flex-row lg:@[30rem]/activity-card:flex-wrap lg:@[30rem]/activity-card:items-center">
          {suggestedDay && (
            <Button
              type="button"
              width="auto"
              variant="secondary"
              disabled={date === suggestedDay}
              className="max-w-full wrap-anywhere"
              onClick={() => {
                onDate(suggestedDay);
                setMonth(monthOf(suggestedDay));
              }}
            >
              {t('planning.useSuggestedDate', { date: formatPlanningDay(locale, suggestedDay) })}
            </Button>
          )}
          {date && (
            <div className="flex flex-wrap items-center gap-x-3">
              <p className="text-sm font-medium">
                {t('planning.selectedDate', { date: formatPlanningDay(locale, date) })}
              </p>
              <button
                type="button"
                className="min-h-11 cursor-pointer text-sm underline"
                onClick={() => {
                  onDate('');
                  calendarSummary.current?.focus();
                }}
              >
                {t('timeline.clearDate')}
              </button>
            </div>
          )}
        </div>
      )}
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
      <details className="space-y-2" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary ref={calendarSummary} className="min-h-11 cursor-pointer content-center text-sm font-medium">
          {label ?? t('timeline.calendar')}
        </summary>
        {open && (
          <WorkMonthGrid
            month={shown}
            day={date}
            minDay={minDay}
            entries={[]}
            onMonth={setMonth}
            showToday={!minDay || today >= minDay}
            onToday={() => setMonth(monthOf(today))}
            onDay={(day) => {
              setMonth(monthOf(day));
              onDate(day);
            }}
            decorateDay={(day) => {
              const phase = moonPhaseOn(day);
              const possible = timing && isRecommendedDay(timing, day);
              const recommended = day === suggestedDay;
              const regional = timing && isRegionalDay(timing, day);
              return {
                label: [
                  formatPlanningDay(locale, day),
                  possible ? t('planning.possibleDays') : '',
                  recommended ? recommendedLabel : '',
                  regional && !possible && !recommended ? t('planning.regionalDays') : '',
                  phase ? t(moonPhaseLabels[phase]) : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
                tone: recommended ? 'recommended' : regional && !possible ? 'regional' : undefined,
                possible,
                badge: phase ? phaseSymbols[phase] : undefined,
              };
            }}
            legend={
              <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
                {!!timing?.recommended.length && (
                  <li>
                    <span
                      aria-hidden="true"
                      className="mr-1 inline-block size-2.5 rounded-xs border border-blue-500 bg-blue-100 dark:border-blue-400 dark:bg-blue-950"
                    />
                    {t('planning.possibleDays')}
                  </li>
                )}
                {suggestedDay && (
                  <li>
                    <span
                      aria-hidden="true"
                      className="mr-1 inline-block size-2.5 rounded-xs bg-green-300 dark:bg-green-700"
                    />
                    {recommendedLabel}
                  </li>
                )}
                {timing?.regional && (
                  <li>
                    <span
                      aria-hidden="true"
                      className="mr-1 inline-block size-2.5 rounded-xs border border-stone-400"
                    />
                    {t('planning.regionalDays')}
                  </li>
                )}
                {primaryMoonPhases.map((phase) => (
                  <li key={phase}>
                    <span aria-hidden="true">{phaseSymbols[phase]} </span>
                    {t(moonPhaseLabels[phase])}
                  </li>
                ))}
              </ul>
            }
          />
        )}
      </details>
    </div>
  );
}
