import { useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import type { WorkEntry } from '@/domain/activities/workModel';
import { monthGridDates } from '@/domain/calendar/calendarMonth';
import { isoDay, isoMonth, LAST_MONTH, monthOf, DAYS_PER_WEEK } from '@/domain/calendar/days';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function WorkMonthGrid({
  month,
  day,
  entries,
  onMonth,
  onDay,
  onToday,
  disabled = false,
  compact = false,
  showToday = true,
  decorateDay,
  renderDayContent,
  legend,
  harvestCounts,
  minDay,
  dayMarker,
  recordNavigation,
}: {
  month: string;
  day: string;
  entries: WorkEntry[];
  recordNavigation?: { previous?: () => void; next?: () => void };
  decorateDay?: (day: string) => {
    label: string;
    tone?: 'suggested' | 'recommended' | 'regional';
    possible?: boolean;
    badge?: string;
  };
  dayMarker?: { date: string; label: string; symbol: string };
  renderDayContent?: (day: string) => ReactNode;
  harvestCounts?: ReadonlyMap<string, number>;
  minDay?: string;
  legend?: ReactNode;
  disabled?: boolean;
  compact?: boolean;
  showToday?: boolean;
  onMonth?: (month: string) => void;
  onDay: (day: string) => void;
  onToday: () => void;
}) {
  const { t, locale } = useI18n();
  const [focus, setFocus] = useState<{ month: string; day: string }>();
  const preferredFocus = focus?.month === month ? focus.day : day.startsWith(month) ? day : `${month}-01`;
  const focusDay = minDay && minDay.startsWith(month) && preferredFocus < minDay ? minDay : preferredFocus;
  const keyboardGrid = !!decorateDay || !!harvestCounts || !!recordNavigation;

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -DAYS_PER_WEEK,
      ArrowDown: DAYS_PER_WEEK,
      Home: -(index % DAYS_PER_WEEK),
      End: DAYS_PER_WEEK - 1 - (index % DAYS_PER_WEEK),
    };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>(`[data-month-day="${index + offset}"]:enabled`)
      ?.focus();
  }
  const first = parseDay(`${month}-01`)!;
  function step(delta: number) {
    const next = new Date(first);
    next.setUTCMonth(next.getUTCMonth() + delta);
    const value = isoMonth(next);
    if (/^\d{4}-\d{2}$/.test(value) && value >= '0001-01') onMonth?.(value);
  }
  return (
    <section
      aria-label={t('timeline.month')}
      className="phone-month-grid space-y-2 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-900"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="min-h-11 min-w-11 cursor-pointer rounded-lg focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={t(recordNavigation ? 'workspace.previousRecord' : 'timeline.previousMonth')}
          disabled={
            disabled ||
            (recordNavigation ? !recordNavigation.previous : month === ((minDay && monthOf(minDay)) || '0001-01'))
          }
          onClick={recordNavigation ? recordNavigation.previous : () => step(-1)}
        >
          ←
        </button>
        <h2 className="min-w-0 flex-1 text-center font-semibold wrap-anywhere" aria-live="polite">
          {first.toLocaleDateString(locale, { month: compact ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' })}
        </h2>
        <button
          type="button"
          className="min-h-11 min-w-11 cursor-pointer rounded-lg focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={t(recordNavigation ? 'workspace.nextRecord' : 'timeline.nextMonth')}
          disabled={disabled || (recordNavigation ? !recordNavigation.next : month === LAST_MONTH)}
          onClick={recordNavigation ? recordNavigation.next : () => step(1)}
        >
          →
        </button>
        {showToday && (
          <button
            type="button"
            className="min-h-11 cursor-pointer rounded-lg px-2 text-sm underline"
            disabled={disabled}
            onClick={onToday}
          >
            {t('timeline.today')}
          </button>
        )}
      </div>
      <div className="max-[359px]:-mx-3 max-[359px]:overflow-x-auto">
        <div className="space-y-2 max-[359px]:min-w-77">
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-stone-500 max-[359px]:gap-0">
            {t('timeline.weekdays')
              .split(',')
              .map((value) => (
                <span key={value}>{value}</span>
              ))}
          </div>
          <div className="grid grid-cols-7 gap-1 max-[359px]:gap-0">
            {monthGridDates(month).map((date, index) => {
              const key = isoDay(date);
              const items = entries.filter((entry) => entry.date === key);
              const decoration = parseDay(key) ? decorateDay?.(key) : undefined;
              const marker = dayMarker?.date === key ? dayMarker : undefined;
              const harvestCount = harvestCounts?.get(key) ?? 0;
              const activityLabel = decoration?.label ?? t('timeline.activities', { date: key, count: items.length });
              const harvestLabel = harvestCount
                ? t(harvestCount === 1 ? 'harvest.countOne' : 'harvest.countMany', { count: harvestCount })
                : undefined;
              const label = [activityLabel, marker?.label, harvestLabel].filter(Boolean).join(', ');
              const fill =
                decoration?.tone === 'suggested'
                  ? 'bg-amber-100 dark:bg-amber-950'
                  : decoration?.tone === 'recommended'
                    ? 'bg-green-100 dark:bg-green-900'
                    : decoration?.possible
                      ? 'bg-blue-100 dark:bg-blue-950'
                      : '';
              const ring =
                decoration?.tone === 'suggested'
                  ? 'ring-2 ring-inset ring-amber-600 dark:ring-amber-400'
                  : decoration?.possible
                    ? 'ring-1 ring-inset ring-blue-500 dark:ring-blue-400'
                    : decoration?.tone === 'recommended'
                      ? 'ring-1 ring-inset ring-green-500 dark:ring-green-400'
                      : decoration?.tone === 'regional'
                        ? 'ring-1 ring-inset ring-stone-400 dark:ring-stone-500'
                        : '';
              return (
                <button
                  type="button"
                  key={key}
                  disabled={disabled || !parseDay(key) || (!!minDay && key < minDay)}
                  aria-label={label}
                  aria-pressed={key === day}
                  aria-current={key === dayKey() ? 'date' : undefined}
                  data-month-day={keyboardGrid ? index : undefined}
                  tabIndex={keyboardGrid ? (key === focusDay ? 0 : -1) : undefined}
                  onFocus={keyboardGrid ? () => setFocus({ month, day: key }) : undefined}
                  onKeyDown={keyboardGrid ? (event) => moveFocus(event, index) : undefined}
                  onClick={() => onDay(key)}
                  className={`group relative ${compact ? 'min-h-11' : 'min-h-12'} cursor-pointer rounded-lg text-sm focus-visible:outline-2 aria-pressed:bg-green-800 aria-pressed:text-white dark:aria-pressed:bg-green-500 dark:aria-pressed:text-green-950 ${key.startsWith(month) ? '' : 'text-stone-400'} ${fill} ${ring}`}
                >
                  {marker && (
                    <span
                      className="absolute start-0.5 top-0.5 text-[10px] leading-none text-green-800 group-aria-pressed:text-white dark:text-green-300 dark:group-aria-pressed:text-green-950"
                      aria-hidden="true"
                    >
                      {marker.symbol}
                    </span>
                  )}
                  {!!harvestCount && (
                    <span
                      className="absolute top-0.5 right-1 text-[10px] leading-none text-violet-700 group-aria-pressed:text-white dark:text-violet-300 dark:group-aria-pressed:text-green-950"
                      aria-hidden="true"
                    >
                      ◆
                    </span>
                  )}
                  {date.getUTCDate()}
                  {renderDayContent && parseDay(key) && (
                    <span className="block min-w-0 space-y-0.5 px-0.5 pb-2 text-start">{renderDayContent(key)}</span>
                  )}
                  <span
                    className="absolute inset-x-0 bottom-0.5 flex justify-center gap-0.5 text-[10px]"
                    aria-hidden="true"
                  >
                    {decoration?.badge && <span>{decoration.badge}</span>}
                    {items.some((item) => item.status === 'planned') && (
                      <span className="text-amber-600 dark:text-amber-300">●</span>
                    )}
                    {items.some((item) => item.status === 'overdue') && (
                      <span className="text-red-700 dark:text-red-300">●</span>
                    )}
                    {items.some((item) => item.status === 'completed') && (
                      <span className="text-green-700 dark:text-green-300">●</span>
                    )}
                    {items.some((item) => item.status === 'cancelled') && <span className="text-stone-500">●</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {legend ?? <p className="text-xs text-stone-600 dark:text-stone-400">{t('timeline.legend')}</p>}
      {!!harvestCounts?.size && (
        <p className="text-xs text-stone-600 dark:text-stone-400">
          <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">
            ◆{' '}
          </span>
          {t('harvest.title')}
        </p>
      )}
    </section>
  );
}
