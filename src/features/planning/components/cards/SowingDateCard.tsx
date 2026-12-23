import { useState } from 'react';
import type { ReactNode } from 'react';

import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { DayLegend } from '@/features/calendar/components/DayLegend';
import { MonthDays } from '@/features/calendar/components/MonthDays';
import { MonthGrid } from '@/features/calendar/components/MonthGrid';
import { MonthSteps } from '@/features/calendar/components/MonthSteps';
import { ActivityWindow } from '@/features/planning/components/timing/ActivityWindow';
import { adviceLegend, dayAdvice, toneLabels } from '@/features/planning/utils/dayAdvice';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { entriesByDate, formatDay, monthOf } from '@/shared/units/days';

export type SowingDate = {
  id: string;
  date: string;
  count: number;
  actual?: number;
  status: 'draft' | 'scheduled' | 'completed' | 'cancelled';
};

const statusLabel = {
  draft: 'planning.calendarDraft',
  scheduled: 'planning.scheduled',
  completed: 'activity.status.completed',
  cancelled: 'activity.status.cancelled',
} as const;

/** What the sowing calendar can change: which sowing is chosen, its date, and a new sowing. */
export type SowingDateActions = {
  onSelect: (id: string) => void;
  onDate: (id: string, date: string) => void;
  onAdd: (date: string) => void;
};

type Props = {
  today: string;
  dates: readonly SowingDate[];
  active: SowingDate | undefined;
  timing?: ActivityTiming;
  disabled: boolean;
  actions: SowingDateActions;
  children?: ReactNode;
};

export function SowingDateCard({ today, dates, active, timing, disabled, actions, children }: Props) {
  const { t, locale } = useI18n();
  const { onSelect, onDate, onAdd } = actions;
  const [navigation, setNavigation] = useState<{ batch?: string; month: string; day?: string }>();
  // A date given elsewhere, as by Use suggested dates, is shown wherever the calendar was.
  if (useChanged([active?.date]) && active?.date) setNavigation(undefined);
  const sameBatch = navigation?.batch === active?.id;
  const current = sameBatch ? navigation : undefined;
  const day = current?.day ?? active?.date ?? '';
  const suggestedDay = timing?.suggestedDay;
  const month = current?.month ?? monthOf(day || suggestedDay || today);
  const byDay = entriesByDate(dates);
  function selectDay(date: string) {
    const other = byDay.get(date)?.find((entry) => entry.id !== active?.id);
    if (other) onSelect(other.id);
    else if (active?.status === 'draft') onDate(active.id, date);
    setNavigation({ batch: other?.id ?? active?.id, month: monthOf(date), day: date });
  }
  return (
    <section className="space-y-3" aria-label={t('planning.sowingDates')}>
      {timing && <ActivityWindow timing={timing} details />}
      <MonthGrid inSection compact month={month} disabled={disabled}>
        <MonthSteps
          onMonth={(month) => setNavigation({ batch: active?.id, month })}
          onToday={() => setNavigation({ batch: active?.id, month: monthOf(today), day: today })}
        />
        <MonthDays
          day={day}
          onDay={selectDay}
          decorate={(date) => {
            const tone = dayAdvice(date, timing);
            return {
              tone,
              label: [
                formatDay(date, locale),
                tone && t(toneLabels[tone]),
                ...(byDay.get(date) ?? []).map(
                  (entry) => `${t(statusLabel[entry.status])} · ${entry.actual ?? entry.count}`,
                ),
              ]
                .filter(Boolean)
                .join('. '),
            };
          }}
          renderContent={(date) => {
            const entries = byDay.get(date);
            return (
              entries && (
                <span aria-hidden="true" className="block text-center text-xs">
                  {entries.reduce((total, entry) => total + (entry.actual ?? entry.count), 0).toLocaleString(locale)}
                </span>
              )
            );
          }}
        />
        <Hint>{t('planning.sowingCalendarHelp')}</Hint>
        <DayLegend entries={adviceLegend(timing, t)} />
      </MonthGrid>
      <ul className="flex flex-wrap gap-2">
        {dates.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={entry.id === active?.id}
              onClick={() => onSelect(entry.id)}
              className="min-h-11 rounded-lg border px-3 text-left text-sm aria-pressed:border-green-700 aria-pressed:bg-green-50 dark:aria-pressed:bg-green-950"
            >
              {entry.date ? formatDay(entry.date, locale) : t('planning.undated')} ·{' '}
              {entry.actual === undefined
                ? t('seedbed.plannedSeeds', { count: entry.count })
                : t('seedbed.sownCount', { count: entry.actual })}
              <span className="block text-xs">{t(statusLabel[entry.status])}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {active?.status === 'draft' && suggestedDay && suggestedDay !== active.date && (
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={disabled}
            onClick={() => {
              onDate(active.id, suggestedDay);
              setNavigation({ batch: active.id, month: monthOf(suggestedDay), day: suggestedDay });
            }}
          >
            {t('planning.useSuggestedDate', { date: formatDay(suggestedDay, locale) })}
          </Button>
        )}
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={disabled}
          onClick={() => onAdd(current?.day && !byDay.has(current.day) ? current.day : '')}
        >
          {t('planning.addSowingBatch')}
        </Button>
      </div>
      {children}
    </section>
  );
}
