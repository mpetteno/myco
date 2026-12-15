import type { WorkEntry, WorkStatus } from '@/domain/activities/workModel';
import { isoDay } from '@/domain/calendar/days';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import type { DayGrid } from '@/features/calendar/types/monthGrid';
import { dayFill, dayRing, dayTabIndex, moveDayFocus } from '@/features/calendar/utils/monthDays';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  date: Date;
  index: number;
  items: readonly WorkEntry[];
  grid: DayGrid;
};

// One dot per status present on the day, in this order.
const statusDots = [
  ['planned', 'text-amber-600 dark:text-amber-300'],
  ['overdue', 'text-red-700 dark:text-red-300'],
  ['completed', 'text-green-700 dark:text-green-300'],
  ['cancelled', 'text-stone-500'],
] as const satisfies readonly (readonly [WorkStatus, string])[];

export function MonthDay({ date, index, items, grid }: Props) {
  const { t } = useI18n();
  const { month, day, days, keyboard } = grid;
  const key = isoDay(date);
  const valid = !!parseDay(key);
  const decoration = valid ? days.decorate?.(key) : undefined;
  const marker = days.marker?.date === key ? days.marker : undefined;
  const harvestCount = days.harvestCounts?.get(key) ?? 0;
  const activityLabel = decoration?.label ?? t('timeline.activities', { date: key, count: items.length });
  const harvestLabel = harvestCount
    ? t(harvestCount === 1 ? 'harvest.countOne' : 'harvest.countMany', { count: harvestCount })
    : undefined;
  const label = [activityLabel, marker?.label, harvestLabel].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      disabled={grid.disabled || !valid || (!!days.minDay && key < days.minDay)}
      aria-label={label}
      aria-pressed={key === day}
      aria-current={key === dayKey() ? 'date' : undefined}
      data-month-day={keyboard ? index : undefined}
      tabIndex={dayTabIndex(keyboard, key === grid.focusDay)}
      onFocus={keyboard ? () => grid.onFocus(key) : undefined}
      onKeyDown={keyboard ? (event) => moveDayFocus(event, index) : undefined}
      onClick={() => grid.onDay(key)}
      className={`group relative ${grid.compact ? 'min-h-11' : 'min-h-12'} cursor-pointer rounded-lg text-sm focus-visible:outline-2 aria-pressed:bg-green-800 aria-pressed:text-white dark:aria-pressed:bg-green-500 dark:aria-pressed:text-green-950 ${key.startsWith(month) ? '' : 'text-stone-400'} ${dayFill(decoration)} ${dayRing(decoration)}`}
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
      {days.renderContent && valid && (
        <span className="block min-w-0 space-y-0.5 px-0.5 pb-2 text-start">{days.renderContent(key)}</span>
      )}
      <span className="absolute inset-x-0 bottom-0.5 flex justify-center gap-0.5 text-[10px]" aria-hidden="true">
        {decoration?.badge && <span>{decoration.badge}</span>}
        {statusDots.map(
          ([status, className]) =>
            items.some((item) => item.status === status) && (
              <span key={status} className={className}>
                ●
              </span>
            ),
        )}
      </span>
    </button>
  );
}
