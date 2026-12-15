import { useState } from 'react';

import { dayInMonth } from '@/domain/activities/gardenTimeline';
import { activityTypeLabels } from '@/domain/activities/workModel';
import type { ActivityType } from '@/domain/activities/workModel';
import { formatPlanningDay } from '@/domain/advice/activityTiming';
import { monthOf } from '@/domain/calendar/days';
import { WorkMonthGrid } from '@/features/calendar/components/WorkMonthGrid';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText } from '@/shared/ui/classNames';
import { keyedByText } from '@/shared/ui/listKeys';

import { focusDraftActivity } from './DraftActivityGroups';

const statusLabels = {
  draft: 'timeline.calendarDraftSelection',
  suggested: 'timeline.calendarSuggested',
  undated: 'timeline.calendarUndated',
  scheduled: 'timeline.activityScheduled',
  completed: 'timeline.completed',
  cancelled: 'timeline.cancelled',
} as const;

type CalendarActivity = ActivityType | 'direct_sowing';

const activityLabels = {
  ...activityTypeLabels,
  direct_sowing: 'timeline.establishmentDirect',
} as const satisfies Record<CalendarActivity, TranslationKey>;

const activityColors: Partial<Record<CalendarActivity, string>> = {
  prepare_ground:
    'border-amber-500 bg-amber-100 text-amber-950 dark:border-amber-400 dark:bg-amber-950 dark:text-amber-100',
  seedbed_sowing:
    'border-violet-500 bg-violet-100 text-violet-950 dark:border-violet-400 dark:bg-violet-950 dark:text-violet-100',
  direct_sowing: 'border-cyan-600 bg-cyan-100 text-cyan-950 dark:border-cyan-400 dark:bg-cyan-950 dark:text-cyan-100',
  transplant: 'border-rose-500 bg-rose-100 text-rose-950 dark:border-rose-400 dark:bg-rose-950 dark:text-rose-100',
};

const neutralDay =
  'border-transparent bg-white/70 text-stone-800 group-aria-pressed:bg-white/15 group-aria-pressed:text-white dark:bg-black/25 dark:text-stone-100 dark:group-aria-pressed:bg-black/10 dark:group-aria-pressed:text-green-950';

const neutralMarker = 'border-stone-600 bg-stone-300 dark:border-stone-300 dark:bg-stone-500';

export type DraftCalendarEntry = {
  id: string;
  date?: string;
  title: string;
  scopes: readonly string[];
  beds: readonly string[];
  activity: CalendarActivity;
  status: keyof typeof statusLabels;
  activityId?: string;
};

export function DraftCalendar({
  entries,
  today,
  onActivity = focusDraftActivity,
}: {
  entries: readonly DraftCalendarEntry[];
  today: string;
  onActivity?: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const [selectedDay, setDay] = useState<string>();
  const byDay = new Map<string, DraftCalendarEntry[]>();
  const undated: DraftCalendarEntry[] = [];
  for (const entry of entries) {
    if (!entry.date) {
      undated.push(entry);
      continue;
    }
    const sameDay = byDay.get(entry.date);
    if (sameDay) sameDay.push(entry);
    else byDay.set(entry.date, [entry]);
  }
  const dates = [...byDay.keys()].sort();
  const day = selectedDay ?? dates.find((date) => date >= today) ?? dates.at(-1) ?? today;
  const agenda = byDay.get(day) ?? [];
  const bedNames = new Intl.ListFormat(locale);

  function dayActivities(date: string) {
    const activities = byDay.get(date);
    if (!activities?.length) return null;
    const markers = new Set(activities.map((entry) => activityColors[entry.activity] ?? neutralMarker));
    return (
      <span aria-hidden="true">
        <span className="flex flex-col items-center gap-0.5 @[36rem]/draft-calendar:hidden">
          <span className={`rounded px-1 text-xs font-semibold tabular-nums ${neutralDay}`}>
            {activities.length.toLocaleString(locale)}
          </span>
          <span className="flex max-w-7 flex-wrap justify-center gap-0.5">
            {[...markers].map((color) => (
              <span key={color} className={`size-1.5 rounded-full border ${color}`} />
            ))}
          </span>
        </span>
        <span className="hidden space-y-0.5 @[36rem]/draft-calendar:block">
          {activities.map((entry) => (
            <span
              key={entry.id}
              className={`block rounded border-s-2 px-1 py-0.5 text-xs leading-tight font-medium wrap-anywhere ${activityColors[entry.activity] ?? neutralDay}`}
            >
              {t(activityLabels[entry.activity])}
            </span>
          ))}
        </span>
      </span>
    );
  }

  function agendaList(items: readonly DraftCalendarEntry[]) {
    return (
      <ul className="space-y-2">
        {items.map((entry) => (
          <li
            key={entry.id}
            className={`space-y-1 rounded-lg border-s-4 px-3 py-2 ${activityColors[entry.activity] ?? 'border-stone-300 bg-stone-50 dark:border-stone-600 dark:bg-stone-900'}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              {entry.activityId ? (
                <button
                  type="button"
                  className="min-h-11 cursor-pointer rounded-sm text-left text-sm font-medium wrap-anywhere underline underline-offset-4 focus-visible:outline-2"
                  aria-describedby={`${entry.id}-calendar-scope`}
                  onClick={() => onActivity(entry.activityId!)}
                >
                  {entry.title}
                </button>
              ) : (
                <p className="text-sm font-medium wrap-anywhere">{entry.title}</p>
              )}
              {entry.status !== 'undated' && (
                <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
                  {t(statusLabels[entry.status])}
                </span>
              )}
            </div>
            <ul id={`${entry.id}-calendar-scope`} className="space-y-1 text-xs text-stone-600 dark:text-stone-300">
              {keyedByText(entry.scopes, (scope) => scope).map(({ key, item: scope }) => (
                <li key={key}>{scope}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section
      aria-label={t('timeline.draftCalendar')}
      className="@container/draft-calendar min-w-0 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 lg:sticky lg:top-6 lg:max-h-[calc(100cqh-2.5rem)] lg:overflow-y-auto dark:border-stone-700 dark:bg-stone-900"
    >
      <h3 className="font-semibold">{t('timeline.draftCalendar')}</h3>
      <WorkMonthGrid
        month={monthOf(day)}
        day={day}
        entries={[]}
        navigation={{
          onDay: setDay,
          onToday: () => setDay(today),
          onMonth: (month) => {
            const date = dayInMonth(day, month);
            if (date) setDay(date);
          },
        }}
        days={{
          decorate: (date) => {
            const activities = byDay.get(date) ?? [];
            const count = activities.length;
            const countLabel = t(count === 1 ? 'timeline.calendarCountOne' : 'timeline.calendarCountMany', {
              date: formatPlanningDay(locale, date),
              count: count.toLocaleString(locale),
            });
            return {
              label: [
                countLabel,
                ...activities.map(
                  (entry) => `${entry.title} · ${bedNames.format(entry.beds)} · ${t(statusLabels[entry.status])}`,
                ),
              ].join('. '),
              tone: activities.some((entry) => entry.status === 'suggested') ? 'recommended' : undefined,
            };
          },
          renderContent: dayActivities,
        }}
        display={{ legend: <></> }}
      />
      <section
        aria-label={t('workspace.agenda')}
        className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-950"
      >
        <h3 aria-live="polite" className="font-semibold">
          {formatPlanningDay(locale, day)}
        </h3>
        {agenda.length ? agendaList(agenda) : <p className={`text-sm ${subduedText}`}>{t('timeline.empty')}</p>}
      </section>
      {!!undated.length && (
        <section aria-label={t('timeline.calendarUndated')} className="space-y-2">
          <h3 className="font-semibold">{t('timeline.calendarUndated')}</h3>
          {agendaList(undated)}
        </section>
      )}
    </section>
  );
}
