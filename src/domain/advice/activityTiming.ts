/*
 * When to sow, plant or transplant: the months of the regional calendar that every crop shares,
 * as date ranges over the twelve months ahead, narrowed to the days seedlings are ready and then
 * to the crops' moon preference. The suggested day is the weekend day nearest the middle of the
 * first range. See docs/suggestions.md, "Choosing an activity date".
 */

import { isoDay, isWeekend, LAST_DAY, MAX_YEAR, MILLIS_PER_DAY } from '@/domain/calendar/days';
import { monthInWindow } from '@/domain/catalogue/calendarMonths';
import { regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import { effectiveCalendar } from '@/domain/catalogue/referenceModel';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { CalendarActivity } from '@/domain/catalogue/referenceOptions';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { parseDay } from '@/domain/records/gardenHistory';
import type { TranslationKey } from '@/shared/i18n/i18n';
import type { Mutable } from '@/shared/types/mutable';

import { moonDirectionAtNoon } from './moonCalendar';
import type { MoonDirection } from './moonCalendar';

export type PlantingActivity = Exclude<CalendarActivity, 'harvest'>;

/** The message that names each way of starting a crop. */
export const plantingActivityLabels = {
  seedbed_sowing: 'planning.seedbed_sowing',
  direct_sowing: 'planning.direct_sowing',
  transplant: 'planning.transplant',
} as const satisfies Record<PlantingActivity, TranslationKey>;

export type TimingPlant = Pick<
  PlantSnapshot,
  'id' | 'cultivarId' | 'name' | 'cultivarName' | 'typeVersion' | 'cultivarVersion'
>;

export type DateRange = { readonly start: string; readonly end: string };

export type ReadinessConstraint = { readonly windows: readonly DateRange[]; readonly pending: boolean };

/** Where the garden is and what the catalogue says, the two sources of every timing. */
export type TimingSource = {
  readonly references: ReferenceData | null;
  readonly location: GardenLocation | undefined;
};

/** The crops to start together, how, and from which day; optionally only once seedlings are ready, in some months. */
export type TimingRequest = {
  readonly plants: readonly TimingPlant[];
  readonly activity: PlantingActivity;
  readonly from: string;
  readonly readiness?: ReadinessConstraint;
  readonly allowedMonths?: readonly number[];
};

type RegionalTiming = {
  readonly status: 'known' | 'unknown' | 'unavailable';
  readonly windows: readonly DateRange[];
};

export type ActivityTiming = {
  readonly regional?: DateRange;
  readonly recommended: readonly DateRange[];
  readonly suggestedDay?: string;
  readonly crops: readonly (RegionalTiming & { readonly crop: TimingPlant })[];
  readonly issue?: 'incompleteWindow' | 'noSharedWindow' | 'noReadinessOverlap';
  readonly lunar?: 'preferred' | 'conflict' | 'noMatch' | 'unavailable';
  readonly preference?: MoonDirection;
};

type MonthSegment = { month: number; range: DateRange };

type ActivityMonths = { readonly status: RegionalTiming['status']; readonly contains: (month: number) => boolean };

export const isRecommendedDay = (timing: ActivityTiming, day: string): boolean =>
  timing.recommended.some((range) => includesDay(range, day));

export const isRegionalDay = (timing: ActivityTiming, day: string): boolean =>
  !!timing.regional && includesDay(timing.regional, day);

export function regionalGrowingWindow(
  { references, location }: TimingSource,
  plant: TimingPlant,
  activity: PlantingActivity,
  from: string,
): RegionalTiming {
  const months = activityMonths(references, regionalCalendar(references, location)?.id, plant, activity);
  return { status: months.status, windows: monthRanges(monthlySegments(from), months) };
}

export function suggestedDay(range: DateRange): string {
  const days = rangeDays(range);
  const middle = (days.length - 1) / 2;
  const weekend = days.reduce<number | undefined>((nearest, day, index) => {
    if (!isWeekend(day)) return nearest;
    return nearest === undefined || Math.abs(index - middle) < Math.abs(nearest - middle) ? index : nearest;
  }, undefined);
  return isoDay(days[weekend ?? Math.floor(middle)]);
}

export function recommendActivityTiming(
  { references, location }: TimingSource,
  { plants, activity, from, readiness, allowedMonths }: TimingRequest,
): ActivityTiming {
  const unique = [
    ...new Map(plants.filter((plant) => plant.id).map((plant) => [plantSelectionKey(plant), plant])).values(),
  ];
  const segments = monthlySegments(from);
  const profile = regionalCalendar(references, location);
  const months = unique.map((plant) => activityMonths(references, profile?.id, plant, activity));
  const crops = unique.map((crop, index) => ({
    crop,
    windows: monthRanges(segments, months[index]),
    status: months[index].status,
  }));
  const result: ActivityTiming = { crops, recommended: [] };
  if (!crops.length || crops.some((crop) => crop.status !== 'known')) return { ...result, issue: 'incompleteWindow' };
  const shared: DateRange[] = [];
  for (const { month, range } of segments) {
    if ((!allowedMonths || allowedMonths.includes(month)) && months.every((item) => item.contains(month)))
      appendRange(shared, range);
  }
  if (!shared.length) return { ...result, issue: 'noSharedWindow' };
  if (readiness?.pending) return { ...result, regional: shared[0] };
  const ready = readyWindow(shared, from, readiness);
  if (!ready) return { ...result, regional: shared[0], issue: 'noReadinessOverlap' };
  const { recommended, lunar, preference } = lunarTiming(references, unique, ready.eligible);
  return {
    crops,
    regional: ready.regional,
    recommended,
    suggestedDay: suggestedDay(recommended[0]),
    lunar,
    preference,
  };
}

export function formatPlanningDay(locale: string, day: string): string {
  return (
    parseDay(day)?.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) ??
    day
  );
}

export function formatPlanningRange(locale: string, range: DateRange): string {
  const formatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return formatter.formatRange(parseDay(range.start)!, parseDay(range.end)!);
}

const includesDay = (range: DateRange, day: string) => day >= range.start && day <= range.end;

function monthlySegments(from: string) {
  const start = parseDay(from);
  if (!start) return [];
  const first = new Date(start);
  first.setUTCDate(1);
  const anniversary = new Date(first);
  anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 1);
  const anniversaryMonthEnd = new Date(anniversary);
  anniversaryMonthEnd.setUTCMonth(anniversaryMonthEnd.getUTCMonth() + 1, 0);
  anniversary.setUTCDate(Math.min(start.getUTCDate(), anniversaryMonthEnd.getUTCDate()) - 1);
  const limit = anniversary.getUTCFullYear() > MAX_YEAR ? LAST_DAY : isoDay(anniversary);
  const segments: MonthSegment[] = [];
  for (
    const cursor = new Date(first);
    cursor.getUTCFullYear() <= MAX_YEAR && isoDay(cursor) <= limit;
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  ) {
    const next = new Date(cursor);
    next.setUTCMonth(next.getUTCMonth() + 1, 0);
    const firstDay = isoDay(cursor),
      lastDay = isoDay(next);
    segments.push({
      month: cursor.getUTCMonth() + 1,
      range: { start: firstDay < from ? from : firstDay, end: lastDay > limit ? limit : lastDay },
    });
  }
  return segments;
}

// The months the calendar allows, joined into ranges of days.
function monthRanges(segments: readonly MonthSegment[], months: ActivityMonths): DateRange[] {
  const windows: DateRange[] = [];
  for (const { month, range } of segments) if (months.contains(month)) appendRange(windows, range);
  return windows;
}

// The first shared range that meets the days every seedling is ready, and the part of it they share.
function readyWindow(
  shared: readonly DateRange[],
  from: string,
  readiness: ReadinessConstraint | undefined,
): { regional: DateRange; eligible: DateRange } | undefined {
  const firstReady =
    readiness?.windows.reduce((latest, range) => (range.start > latest ? range.start : latest), from) ?? from;
  const lastReady =
    readiness?.windows.reduce((earliest, range) => (range.end < earliest ? range.end : earliest), LAST_DAY) ?? LAST_DAY;
  const regional = shared.find(
    (range) => range.end >= firstReady && range.start <= lastReady && firstReady <= lastReady,
  );
  if (!regional) return undefined;
  const eligible = {
    start: regional.start > firstReady ? regional.start : firstReady,
    end: regional.end < lastReady ? regional.end : lastReady,
  };
  return { regional, eligible };
}

// Narrows the eligible days to the moon the crops prefer. Crops that disagree keep every day.
function lunarTiming(
  references: ReferenceData | null,
  plants: readonly TimingPlant[],
  eligible: DateRange,
): { recommended: DateRange[]; lunar: ActivityTiming['lunar']; preference?: MoonDirection } {
  const preferences = new Set(plants.flatMap((plant) => effectiveMoonPreference(references, plant) ?? []));
  const [preference] = preferences;
  if (preferences.size > 1) return { recommended: [eligible], lunar: 'conflict' };
  if (!preference) return { recommended: [eligible], lunar: undefined };
  const days = rangeDays(eligible).map(isoDay);
  const directions = days.map(moonDirectionAtNoon);
  if (directions.some((direction) => !direction)) return { recommended: [eligible], lunar: 'unavailable', preference };
  const matching: DateRange[] = [];
  days.forEach((day, index) => {
    if (directions[index] === preference) appendRange(matching, { start: day, end: day });
  });
  if (!matching.length) return { recommended: [eligible], lunar: 'noMatch', preference };
  return { recommended: matching, lunar: 'preferred', preference };
}

function appendRange(ranges: Mutable<DateRange>[], range: DateRange) {
  const last = ranges.at(-1);
  if (last && Date.parse(range.start) - Date.parse(last.end) === MILLIS_PER_DAY) last.end = range.end;
  else ranges.push({ ...range });
}

function activityMonths(
  references: ReferenceData | null,
  profileId: string | undefined,
  plant: TimingPlant,
  activity: PlantingActivity,
): ActivityMonths {
  const entries =
    references && profileId
      ? effectiveCalendar(references, plant.id, profileId, plant.cultivarId).filter(
          (entry) => entry.activity === activity,
        )
      : [];
  const windows =
    references?.calendar_windows.filter((window) => entries.some((entry) => entry.id === window.calendar_entry_id)) ??
    [];
  return {
    status: windowStatus(windows.length, entries.length),
    contains: (month: number) => windows.some((window) => monthInWindow(month, window.start_month, window.end_month)),
  };
}

function windowStatus(windows: number, entries: number): RegionalTiming['status'] {
  if (windows) return 'known';
  return entries ? 'unavailable' : 'unknown';
}

function rangeDays(range: DateRange) {
  const first = Date.parse(range.start),
    last = Date.parse(range.end);
  return Array.from(
    { length: 1 + (last - first) / MILLIS_PER_DAY },
    (_, index) => new Date(first + index * MILLIS_PER_DAY),
  );
}

// A variety's own preference, "any" included, replaces its crop's. Undefined means any moon.
function effectiveMoonPreference(references: ReferenceData | null, plant: TimingPlant): MoonDirection | undefined {
  const crop = references?.crops.find((row) => row.id === plant.id);
  const cultivar = references?.plant_cultivars.find((row) => row.id === plant.cultivarId && row.crop_id === plant.id);
  const phase = cultivar?.moon_preference ?? crop?.moon_preference;
  return phase === 'waxing' || phase === 'waning' ? phase : undefined;
}
