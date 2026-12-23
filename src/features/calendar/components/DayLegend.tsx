import type { LegendEntry } from '@/features/calendar/types/monthGrid';
import { toneLook } from '@/features/calendar/utils/monthDays';

/** What the colours and signs of a month grid's days mean, under the grid. */
export function DayLegend({ entries }: { entries: readonly LegendEntry[] }) {
  if (!entries.length) return null;
  return (
    <ul data-calendar-legend className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
      {entries.map(({ label, symbol, tone, color }) => (
        <li key={label}>
          {symbol ? (
            <span aria-hidden="true">{symbol} </span>
          ) : (
            <span
              aria-hidden="true"
              className={`me-1 inline-block size-3 rounded-xs align-[-2px] ${tone ? toneLook[tone] : `border ${color}`}`}
            />
          )}
          {label}
        </li>
      ))}
    </ul>
  );
}
