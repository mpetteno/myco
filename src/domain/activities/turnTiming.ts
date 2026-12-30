/*
 * When each turn of an area planted a part at a time is best planted. The first goes on the first
 * weekend of the season, to leave room for the others. Each next one follows the turn before by the
 * days between turns, on the nearest weekend, whatever the moon the crop prefers. A turn past the
 * end of the season waits for the next season of the same year, else it has no day. A turn done or
 * scheduled on another day than advised moves the advice of those after it. A crop with no calendar
 * has no season: its turns follow the days between them alone, and name no window.
 * See docs/suggestions.md, "Turns of a staggered planting".
 */

import type { ActivityTiming, DateRange } from '@/domain/advice/activityTiming';
import { addDays, addDaysOrLast, FIRST_DAY, isWeekendDay, LAST_DAY, yearOf } from '@/shared/units/days';

// A turn to time: its day is empty until one is chosen.
type TurnDay = { readonly id: string; readonly day: string };

type Season = {
  readonly today: string;
  /** The timing of the crop on its own, from today. */
  readonly timing: ActivityTiming;
  /** The days between two turns, null when neither the area nor the catalogue says. */
  readonly intervalDays: number | null;
};

// A turn moves this many days at most to fall on a weekend.
const WEEKEND_REACH_DAYS = 3;

// Every day there is: what the turns of a crop with no calendar are held to.
const EVERY_DAY: DateRange = { start: FIRST_DAY, end: LAST_DAY };

/** The timing of each turn by its id, from the turns of one crop in their order. */
export function turnTimings(turns: readonly TurnDay[], season: Season): Map<string, ActivityTiming> {
  const timings = new Map<string, ActivityTiming>();
  let previous: string | undefined;
  for (const { id, day } of turns) {
    const timing = previous === undefined ? firstTiming(season.timing) : nextTiming(previous, season);
    timings.set(id, timing);
    previous = day || (timing.suggestedDay ?? '');
  }
  return timings;
}

function firstTiming(timing: ActivityTiming): ActivityTiming {
  const [first] = timing.recommended;
  if (!first) return timing;
  const weekend = timing.recommended.map(firstWeekend).find((day) => day !== undefined);
  return { ...timing, suggestedDay: weekend ?? first.start };
}

function nextTiming(previous: string, { today, timing, intervalDays }: Season): ActivityTiming {
  const none = { crops: timing.crops, regional: timing.regional, recommended: [] };
  if (intervalDays === null) return { ...none, issue: 'noTurnInterval' };
  const due = previous && addDays(previous, intervalDays);
  // The turn before has no day: neither has this one.
  if (!due) return { ...none, issue: timing.issue ?? 'seasonOver' };
  // Late already: the weekend that comes.
  const target = due <= today ? (firstWeekend({ start: today, end: LAST_DAY }) ?? today) : due;
  const reach = { start: addDaysOrLast(target, -WEEKEND_REACH_DAYS), end: addDaysOrLast(target, WEEKEND_REACH_DAYS) };
  const start = [reach.start, today, addDaysOrLast(previous, 1)].sort().at(-1) ?? today;
  const seasons = seasonsOf(timing);
  for (const window of seasons) {
    const days = { start: start > window.start ? start : window.start, end: earliest(reach.end, window.end) };
    const day = nearestDay(days, target);
    const regional = window === EVERY_DAY ? timing.regional : window;
    if (day) return { ...none, regional, recommended: [days], suggestedDay: day };
  }
  const next = seasons.find((window) => window.start > target && yearOf(window.start) === yearOf(target));
  if (!next) return { ...none, issue: 'seasonOver' };
  const day = firstWeekend(next) ?? next.start;
  const days = { start: next.start, end: earliest(addDaysOrLast(day, WEEKEND_REACH_DAYS), next.end) };
  return { ...none, regional: next, recommended: [days], suggestedDay: day };
}

// The windows of the crop; without a calendar for it, the days between turns decide alone.
function seasonsOf({ crops: [crop] }: ActivityTiming): readonly DateRange[] {
  return crop?.status === 'known' ? crop.windows : [EVERY_DAY];
}

// The weekend day nearest `target` among `days`, the later of two; without one, `target` itself when it is one of them.
function nearestDay(days: DateRange, target: string): string | undefined {
  const inside = (day: string) => day >= days.start && day <= days.end;
  for (let apart = 0; apart <= WEEKEND_REACH_DAYS; apart += 1)
    for (const day of [addDaysOrLast(target, apart), addDaysOrLast(target, -apart)])
      if (inside(day) && isWeekendDay(day)) return day;
  return inside(target) ? target : undefined;
}

function firstWeekend({ start, end }: DateRange): string | undefined {
  for (let day = start; day <= end; day = addDaysOrLast(day, 1)) if (isWeekendDay(day)) return day;
  return undefined;
}

const earliest = (a: string, b: string): string => (a < b ? a : b);
