import { useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { formatPlanningDay } from '../suggestions/activityTiming';
import { WorkMonthGrid } from '../work-calendar/WorkMonthGrid';
import type { ActivityType } from '../work-calendar/workModel';
import { focusDraftActivity } from './DraftActivityGroups';
import { dayInMonth } from './gardenTimeline';

const statusLabels = {
  draft: 'timeline.calendarDraftSelection',
  scheduled: 'timeline.activityScheduled',
  deferred: 'timeline.calendarNotIncluded',
} as const;

type CalendarActivity = ActivityType | 'direct_sowing';
const activityColors: Partial<Record<CalendarActivity, string>> = {
  prepare_ground: 'border-amber-500 bg-amber-100 text-amber-950 dark:border-amber-400 dark:bg-amber-950 dark:text-amber-100',
  seedbed_sowing: 'border-violet-500 bg-violet-100 text-violet-950 dark:border-violet-400 dark:bg-violet-950 dark:text-violet-100',
  direct_sowing: 'border-cyan-600 bg-cyan-100 text-cyan-950 dark:border-cyan-400 dark:bg-cyan-950 dark:text-cyan-100',
  transplant: 'border-rose-500 bg-rose-100 text-rose-950 dark:border-rose-400 dark:bg-rose-950 dark:text-rose-100',
};
const neutralDay = 'border-transparent bg-white/70 text-stone-800 group-aria-pressed:bg-white/15 group-aria-pressed:text-white dark:bg-black/25 dark:text-stone-100 dark:group-aria-pressed:bg-black/10 dark:group-aria-pressed:text-green-950';

export type DraftCalendarEntry = {
  id: string;
  date: string;
  title: string;
  scopes: string[];
  beds: string[];
  activity: CalendarActivity;
  status: keyof typeof statusLabels;
  activityId?: string;
};

function abbreviateActivityName(name: string, locale: string) {
  const graphemes = new Intl.Segmenter(locale, { granularity: 'grapheme' });
  const words = [...new Intl.Segmenter(locale, { granularity: 'word' }).segment(name)]
    .filter(part => part.isWordLike).map(part => part.segment);
  if (words.length > 1) {
    return words.slice(0, 4).map(word => graphemes.segment(word).containing(0)?.segment).join('').toLocaleUpperCase(locale);
  }
  const letters = [...graphemes.segment(name)];
  return letters.length > 4 ? letters.slice(0, 4).map(part => part.segment).join('') + '.' : name;
}

function CalendarActivityName({ name, locale }: { name: string; locale: string }) {
  const label = useRef<HTMLSpanElement>(null);
  const fullName = useRef<HTMLSpanElement>(null);
  const [abbreviated, setAbbreviated] = useState(false);

  useLayoutEffect(() => {
    const available = label.current;
    const full = fullName.current;
    if (!available || !full) return;
    const update = () => setAbbreviated(full.getBoundingClientRect().width > available.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(available);
    observer.observe(full);
    return () => observer.disconnect();
  }, [name]);

  return <span ref={label} className="relative block overflow-hidden font-semibold">
    <span ref={fullName} className={`inline-block w-max whitespace-nowrap ${abbreviated ? 'invisible absolute start-0 top-0' : ''}`}>{name}</span>
    {abbreviated && <abbr title={name} className="block truncate no-underline">{abbreviateActivityName(name, locale)}</abbr>}
  </span>;
}

export function DraftCalendar({ entries, today }: { entries: DraftCalendarEntry[]; today: string }) {
  const { t, locale } = useI18n();
  const [selectedDay, setDay] = useState<string>();
  const byDay = new Map<string, DraftCalendarEntry[]>();
  for (const entry of entries) {
    const sameDay = byDay.get(entry.date);
    if (sameDay) sameDay.push(entry);
    else byDay.set(entry.date, [entry]);
  }
  const dates = [...byDay.keys()].sort();
  const day = selectedDay ?? dates.find(date => date >= today) ?? dates.at(-1) ?? today;
  const agenda = byDay.get(day) ?? [];
  const bedNames = new Intl.ListFormat(locale);

  return <section aria-label={t('timeline.draftCalendar')} className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 @[68rem]:max-h-full @[68rem]:overflow-y-auto @[68rem]:overscroll-y-contain dark:border-stone-700 dark:bg-stone-900">
    <h3 className="font-semibold">{t('timeline.draftCalendar')}</h3>
    <WorkMonthGrid month={day.slice(0, 7)} day={day} entries={[]} onDay={setDay} onToday={() => setDay(today)}
      onMonth={month => { const date = dayInMonth(day, month); if (date) setDay(date); }} legend={<></>}
      decorateDay={date => {
        const activities = byDay.get(date) ?? [];
        const count = activities.length;
        const countLabel = t(count === 1 ? 'timeline.calendarCountOne' : 'timeline.calendarCountMany', {
          date: formatPlanningDay(locale, date), count: count.toLocaleString(locale),
        });
        return {
          label: [countLabel, ...activities.map(entry => `${entry.title} · ${bedNames.format(entry.beds)}`)].join('. '),
          possible: count > 0,
        };
      }} renderDayContent={date => byDay.get(date)?.map(entry => <span key={entry.id}
        className={`block rounded border-s-2 px-1 py-0.5 text-[0.6875rem] leading-tight wrap-anywhere ${activityColors[entry.activity] ?? neutralDay}`}>
        <CalendarActivityName name={entry.title} locale={locale} />
        <span className="block">{bedNames.format(entry.beds)}</span>
      </span>)} />
    <section aria-label={t('workspace.agenda')} className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-950">
      <h3 aria-live="polite" className="font-semibold">{formatPlanningDay(locale, day)}</h3>
      {agenda.length ? <ul className="space-y-2">{agenda.map(entry => <li key={entry.id}
        className={`space-y-1 rounded-lg border-s-4 px-3 py-2 ${activityColors[entry.activity] ?? 'border-stone-300 bg-stone-50 dark:border-stone-600 dark:bg-stone-900'}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          {entry.activityId ? <button type="button" className="min-h-11 cursor-pointer rounded-sm text-left text-sm font-medium underline underline-offset-4 wrap-anywhere focus-visible:outline-2"
            aria-describedby={`${entry.id}-calendar-scope`} onClick={() => entry.activityId && focusDraftActivity(entry.activityId)}>{entry.title}</button>
            : <p className="text-sm font-medium wrap-anywhere">{entry.title}</p>}
          <span className="text-xs font-medium text-stone-600 dark:text-stone-300">{t(statusLabels[entry.status])}</span>
        </div>
        <ul id={`${entry.id}-calendar-scope`} className="space-y-1 text-xs text-stone-600 dark:text-stone-300">
          {entry.scopes.map((scope, index) => <li key={index}>{scope}</li>)}
        </ul>
      </li>)}</ul> : <p className="text-sm text-stone-600 dark:text-stone-300">{t('timeline.empty')}</p>}
    </section>
  </section>;
}
