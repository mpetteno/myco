import { useState } from 'react';
import type { ReactNode } from 'react';

import { formatPlanningDay, isRecommendedDay } from '@/domain/advice/activityTiming';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { monthOf } from '@/domain/calendar/days';
import { WorkMonthGrid } from '@/features/calendar/components/WorkMonthGrid';
import { ActivityWindow } from '@/features/planning/components/timing/ActivityWindow';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

export type SowingDate = {
  id: string;
  date: string;
  count: number;
  actual?: number;
  status: 'draft' | 'scheduled' | 'completed' | 'cancelled';
};

const statusLabel = {
  draft: 'timeline.calendarDraftSelection',
  scheduled: 'timeline.activityScheduled',
  completed: 'timeline.completed',
  cancelled: 'timeline.cancelled',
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
  const sameBatch = navigation?.batch === active?.id;
  const current = sameBatch ? navigation : undefined;
  const day = current?.day ?? active?.date ?? '';
  const suggestedDay = timing?.suggestedDay;
  const month = current?.month ?? monthOf(day || suggestedDay || today);
  const byDay = new Map<string, SowingDate[]>();
  for (const entry of dates) {
    if (!entry.date) continue;
    const entries = byDay.get(entry.date) ?? [];
    entries.push(entry);
    byDay.set(entry.date, entries);
  }
  function selectDay(date: string) {
    const other = byDay.get(date)?.find((entry) => entry.id !== active?.id);
    if (other) onSelect(other.id);
    else if (active?.status === 'draft') onDate(active.id, date);
    setNavigation({ batch: other?.id ?? active?.id, month: monthOf(date), day: date });
  }
  return (
    <section className="space-y-3" aria-label={t('timeline.sowingDates')}>
      {timing && <ActivityWindow timing={timing} details />}
      <WorkMonthGrid
        month={month}
        day={day}
        entries={[]}
        navigation={{
          onMonth: (month) => setNavigation({ batch: active?.id, month }),
          onToday: () => setNavigation({ batch: active?.id, month: monthOf(today), day: today }),
          onDay: selectDay,
        }}
        days={{
          decorate: (date) => ({
            tone: sowingDayTone(date, timing),
            label: [
              formatPlanningDay(locale, date),
              date === suggestedDay && t('timeline.sowingCalendarSuggestion'),
              date !== suggestedDay && timing && isRecommendedDay(timing, date) && t('planning.possibleDays'),
              ...(byDay.get(date) ?? []).map(
                (entry) => `${t(statusLabel[entry.status])} · ${entry.actual ?? entry.count}`,
              ),
            ]
              .filter(Boolean)
              .join('. '),
          }),
          renderContent: (date) => {
            const entries = byDay.get(date);
            return (
              entries && (
                <span aria-hidden="true" className="block text-center text-xs">
                  {entries.reduce((total, entry) => total + (entry.actual ?? entry.count), 0).toLocaleString(locale)}
                </span>
              )
            );
          },
        }}
        display={{
          disabled,
          compact: true,
          legend: (
            <div className="space-y-1 text-xs text-stone-600 dark:text-stone-300">
              <p>{t('timeline.sowingCalendarHelp')}</p>
              {suggestedDay && (
                <p>
                  <span
                    aria-hidden="true"
                    className="me-1 inline-block size-2.5 rounded-xs bg-amber-100 ring-1 ring-amber-600 dark:bg-amber-950 dark:ring-amber-400"
                  />
                  {t('timeline.sowingCalendarSuggestion')}
                </p>
              )}
            </div>
          ),
        }}
      />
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
              {entry.date ? formatPlanningDay(locale, entry.date) : t('timeline.calendarUndated')} ·{' '}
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
            {t('planning.useSuggestedDate', { date: formatPlanningDay(locale, suggestedDay) })}
          </Button>
        )}
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={disabled}
          onClick={() => onAdd(current?.day && !byDay.has(current.day) ? current.day : '')}
        >
          {t('timeline.addSowingDate')}
        </Button>
      </div>
      {children}
    </section>
  );
}

// The suggested day stands out first, then the days the calendar recommends.
function sowingDayTone(date: string, timing: ActivityTiming | undefined): 'suggested' | 'recommended' | undefined {
  if (date === timing?.suggestedDay) return 'suggested';
  return timing && isRecommendedDay(timing, date) ? 'recommended' : undefined;
}
