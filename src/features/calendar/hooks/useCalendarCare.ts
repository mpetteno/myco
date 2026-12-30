/*
 * The care to do as the full calendar shows it: the care of the garden whose workspace opened
 * the calendar, each on its next day alone, for the day, the month or all the dates the agenda
 * lists. It is shown while the filters cover that garden and the active work of every kind, or
 * of care; a bed chosen in the filters limits it to that bed. The care of another garden is
 * listed in its own workspace. See docs/activities.md, "Care after planting".
 */

import { parseGardenBedKey } from '@/domain/calendar/gardenBedKey';
import type { CareDays, CareDue, CareGarden } from '@/features/calendar/types/careDue';
import type { CalendarDates } from '@/features/calendar/types/workCalendar';
import { FIRST_DAY, LAST_DAY, monthBounds } from '@/shared/units/days';

import { useCareDue } from './useCareDue';
import type { ShownWorkCalendar } from './useWorkCalendar';

/** The care to do of `garden` in the calendar `work`; none while its filters leave it out. */
export function useCalendarCare(
  garden: CareGarden,
  work: Pick<ShownWorkCalendar, 'dates' | 'filters' | 'covered'>,
): CareDue | undefined {
  const { bedKey, status, activity } = work.filters.current;
  const bed = parseGardenBedKey(bedKey);
  const place = bed?.gardenId === garden.id ? { bedId: bed.bedId } : undefined;
  const care = useCareDue({ ...garden, place }, shownDays(work.dates));
  const covered = work.covered.some(({ id }) => id === garden.id) && (!bedKey || !!place);
  const kind = !status && (!activity || activity === 'care');
  return covered && kind ? care : undefined;
}

function shownDays({ range, month }: CalendarDates): CareDays {
  if (range.kind === 'day') return { from: range.day, to: range.day };
  if (range.kind === 'all') return { from: FIRST_DAY, to: LAST_DAY };
  // A month the calendar cannot show has no day, and so no care.
  return monthBounds(month) ?? { from: LAST_DAY, to: FIRST_DAY };
}
