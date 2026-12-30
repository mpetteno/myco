import type { CalendarEntry, WorkStatus } from '@/domain/calendar/calendarEntries';
import type { DayGrid } from '@/features/calendar/types/monthGrid';
import { moveDayFocus, toneLook } from '@/features/calendar/utils/monthDays';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';
import { utcDay, parseDay, formatDay } from '@/shared/units/days';

type Props = {
  date: Date;
  index: number;
  items: readonly CalendarEntry[];
  grid: DayGrid;
};

// One dot per status present on the day, in this order.
const statusDots = [
  ['planned', 'text-amber-600 dark:text-amber-300'],
  ['overdue', 'text-red-700 dark:text-red-300'],
  ['completed', 'text-green-700 dark:text-green-300'],
  ['cancelled', mutedText],
] as const satisfies readonly (readonly [WorkStatus, string])[];

// A mark in the corner of the chosen day takes the colour of its number.
const pressedMark = 'group-aria-pressed:text-white dark:group-aria-pressed:text-green-950';

export function MonthDay({ date, index, items, grid }: Props) {
  const { t, locale } = useI18n();
  const today = useToday();
  const { month, day, minDay, decorate, renderContent } = grid;
  const key = utcDay(date);
  const valid = !!parseDay(key);
  const decoration = valid ? decorate?.(key) : undefined;
  const marker = grid.marker?.date === key ? grid.marker : undefined;
  const harvestCount = grid.harvestCounts?.get(key) ?? 0;
  const activityLabel =
    decoration?.label ?? t('calendar.dayActivities', { date: formatDay(key, locale), count: items.length });
  const careCount = grid.careCounts?.get(key) ?? 0;
  const harvestLabel = harvestCount ? t('harvest.count', { count: harvestCount }) : undefined;
  const careLabel = careCount ? t('care.count', { count: careCount }) : undefined;
  const label = [activityLabel, marker?.label, careLabel, harvestLabel].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      disabled={grid.disabled || !valid || (!!minDay && key < minDay)}
      aria-label={label}
      aria-pressed={key === day}
      aria-current={key === today ? 'date' : undefined}
      data-month-day={index}
      tabIndex={key === grid.focusDay ? 0 : -1}
      onFocus={() => grid.onFocus(key)}
      onKeyDown={(event) => moveDayFocus(event, index)}
      onClick={() => grid.onDay(key)}
      className={`group relative ${grid.compact ? 'min-h-11' : 'min-h-12'} cursor-pointer rounded-lg text-sm focus-visible:outline-2 aria-pressed:bg-green-800 aria-pressed:text-white dark:aria-pressed:bg-green-500 dark:aria-pressed:text-green-950 ${key.startsWith(month) ? '' : 'text-stone-600 dark:text-stone-400'} ${decoration?.tone ? toneLook[decoration.tone] : ''}`}
    >
      {marker && (
        <span
          className="absolute start-0.5 top-0.5 text-[10px] leading-none text-green-800 group-aria-pressed:text-white dark:text-green-300 dark:group-aria-pressed:text-green-950"
          aria-hidden="true"
        >
          {marker.symbol}
        </span>
      )}
      {(!!careCount || !!harvestCount) && (
        <span className="absolute top-0.5 right-1 flex gap-0.5 text-[10px] leading-none" aria-hidden="true">
          {!!careCount && <span className={`text-sky-700 dark:text-sky-300 ${pressedMark}`}>✚</span>}
          {!!harvestCount && <span className={`text-violet-700 dark:text-violet-300 ${pressedMark}`}>◆</span>}
        </span>
      )}
      <span className={key === today ? 'font-bold underline' : undefined}>{date.getUTCDate()}</span>
      {renderContent && valid && (
        <span className="block min-w-0 space-y-0.5 px-0.5 pb-2 text-start">{renderContent(key)}</span>
      )}
      <span className="absolute inset-x-0 bottom-0.5 flex justify-center gap-0.5 text-[10px]" aria-hidden="true">
        {decoration?.badge && <span>{decoration.badge}</span>}
        {statusDots.map(
          ([status, className]) =>
            items.some((item) => item.status === status) && (
              <span
                key={status}
                className={`${className} group-aria-pressed:text-white dark:group-aria-pressed:text-green-950`}
              >
                ●
              </span>
            ),
        )}
      </span>
    </button>
  );
}
