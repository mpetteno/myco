import { useState } from 'react';

import { activityTypeLabels } from '@/domain/activities/activities';
import { DayLegend } from '@/features/calendar/components/DayLegend';
import { MonthDays } from '@/features/calendar/components/MonthDays';
import { MonthGrid } from '@/features/calendar/components/MonthGrid';
import { MonthSteps } from '@/features/calendar/components/MonthSteps';
import { DraftCalendarAgenda } from '@/features/planning/components/DraftCalendarAgenda';
import type { DraftCalendarActivity, DraftCalendarEntry } from '@/features/planning/types/draftPlanScreen';
import { focusDraftActivity } from '@/features/planning/utils/cardOpening';
import { toneLabels } from '@/features/planning/utils/dayAdvice';
import { entryActivityColors } from '@/features/planning/utils/draftCalendarLook';
import { statusLabels } from '@/features/planning/utils/statusLabels';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText } from '@/shared/ui/classNames';
import { dayInMonth, entriesByDate, formatDay, monthOf } from '@/shared/units/days';

const activityLabels = {
  ...activityTypeLabels,
  direct_sowing: 'planning.methodDirect',
} as const satisfies Record<DraftCalendarActivity, TranslationKey>;

// The kinds with a colour of their own, in the order of the legend.
const colouredKinds = ['direct_sowing', 'transplant', 'seedbed_sowing'] as const;

const neutralDay =
  'border-transparent bg-white/70 text-stone-800 group-aria-pressed:bg-white/15 group-aria-pressed:text-white dark:bg-black/25 dark:text-stone-100 dark:group-aria-pressed:bg-white/25 dark:group-aria-pressed:text-green-950';

const neutralMarker = 'border-stone-600 bg-stone-300 dark:border-stone-300 dark:bg-stone-500';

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
  const byDay = entriesByDate(entries);
  const undated = entries.filter((entry) => !entry.date);
  const dates = [...byDay.keys()].sort();
  const day = selectedDay ?? dates.find((date) => date >= today) ?? dates.at(-1) ?? today;
  const agenda = byDay.get(day) ?? [];
  const bedNames = new Intl.ListFormat(locale);
  const dated = [...byDay.values()].flat();
  const legend = [
    ...colouredKinds
      .filter((kind) => dated.some((entry) => entry.activity === kind))
      .map((kind) => ({ color: entryActivityColors[kind], label: t(activityLabels[kind]) })),
    ...(dated.some((entry) => !entryActivityColors[entry.activity])
      ? [{ color: neutralMarker, label: t('activity.type.other') }]
      : []),
    ...(dated.some((entry) => entry.status === 'suggested')
      ? [{ tone: 'suggested' as const, label: t(toneLabels.suggested) }]
      : []),
  ];

  function dayActivities(date: string) {
    const activities = byDay.get(date);
    if (!activities?.length) return null;
    const markers = new Set(activities.map((entry) => entryActivityColors[entry.activity] ?? neutralMarker));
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
              className={`block rounded border-s-2 px-1 py-0.5 text-xs leading-tight font-medium wrap-anywhere ${entryActivityColors[entry.activity] ?? neutralDay}`}
            >
              {t(activityLabels[entry.activity])}
            </span>
          ))}
        </span>
      </span>
    );
  }

  return (
    <section
      aria-label={t('planning.draftCalendar')}
      className="@container/draft-calendar min-w-0 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 lg:sticky lg:top-6 lg:max-h-[calc(100cqh-2.5rem)] lg:overflow-y-auto dark:border-stone-700 dark:bg-stone-900"
    >
      <h2 className="font-semibold">{t('planning.draftCalendar')}</h2>
      <MonthGrid inSection month={monthOf(day)}>
        <MonthSteps
          onToday={() => setDay(today)}
          onMonth={(month) => {
            const date = dayInMonth(day, month);
            if (date) setDay(date);
          }}
        />
        <MonthDays
          day={day}
          onDay={setDay}
          renderContent={dayActivities}
          decorate={(date) => {
            const activities = byDay.get(date) ?? [];
            const countLabel = t('planning.dayCount', { date: formatDay(date, locale), count: activities.length });
            return {
              label: [
                countLabel,
                ...activities.map(
                  (entry) => `${entry.title} · ${bedNames.format(entry.beds)} · ${t(statusLabels[entry.status])}`,
                ),
              ].join('. '),
              tone: activities.some((entry) => entry.status === 'suggested') ? 'suggested' : undefined,
            };
          }}
        />
        <DayLegend entries={legend} />
      </MonthGrid>
      <section
        aria-label={t('workspace.agenda')}
        className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-950"
      >
        <h3 aria-live="polite" className="font-semibold">
          {formatDay(day, locale)}
        </h3>
        {agenda.length ? (
          <DraftCalendarAgenda items={agenda} onActivity={onActivity} />
        ) : (
          <p className={`text-sm ${subduedText}`}>{t('calendar.emptyDay')}</p>
        )}
      </section>
      {!!undated.length && (
        <section aria-label={t('planning.undated')} className="space-y-2">
          <h3 className="font-semibold">{t('planning.undated')}</h3>
          <DraftCalendarAgenda items={undated} onActivity={onActivity} />
        </section>
      )}
    </section>
  );
}
