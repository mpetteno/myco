/*
 * When to sow, plant or transplant: the months of the regional calendar that every crop shares,
 * as date ranges over the twelve months ahead, narrowed to the days seedlings are ready and then
 * to the crops' moon preference. The suggested day is the weekend day nearest the middle of the
 * first range. See docs/suggestions.md, "Choosing an activity date".
 */

import { effectiveCrop } from '@/domain/catalogue/catalogue';
import { cropCalendar, regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { PlantingCalendarStatus, CropCalendar } from '@/domain/catalogue/plantingCalendar';
import type { CalendarActivity } from '@/domain/catalogue/referenceOptions';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { TranslationKey } from '@/shared/i18n/i18n';
import type { Mutable } from '@/shared/types/mutable';
import { utcDay, isWeekend, LAST_DAY, MAX_YEAR, MILLIS_PER_DAY, parseDay } from '@/shared/units/days';

import { moonDirectionAtNoon } from './moonCalendar';
import type { MoonDirection } from './moonCalendar';

export type PlantingActivity = Exclude<CalendarActivity, 'harvest'>;

/** The message that names each way of starting a crop. */
export const plantingActivityLabels = {
  seedbed_sowing: 'planning.seedbed_sowing',
  direct_sowing: 'planning.direct_sowing',
  transplant: 'planning.transplant',
} as const satisfies Record<PlantingActivity, TranslationKey>;

export type TimingCrop = Pick<
  CropSnapshot,
  'id' | 'cultivarId' | 'name' | 'cultivarName' | 'typeVersion' | 'cultivarVersion'
>;

export type DateRange = { readonly start: string; readonly end: string };

export type ReadinessConstraint = { readonly windows: readonly DateRange[]; readonly pending: boolean };

/** Where the garden is and what the catalogue says, the two sources of every timing. */
export type TimingSource = {
  readonly references: ReferenceTablesWithCrops | null;
  readonly location: GardenLocation | undefined;
};

/** The crops to start together, how, and from which day; optionally only once seedlings are ready, in some months. */
export type TimingRequest = {
  readonly crops: readonly TimingCrop[];
  readonly activity: PlantingActivity;
  readonly from: string;
  readonly readiness?: ReadinessConstraint;
  readonly allowedMonths?: readonly number[];
};

type RegionalTiming = {
  readonly status: PlantingCalendarStatus;
  readonly windows: readonly DateRange[];
};

// Why a timing has no day; the last two are of a turn of an area planted a part at a time (`turnTiming.ts`).
const timingIssues = [
  'incompleteWindow',
  'noSharedWindow',
  'noReadinessOverlap',
  'seasonOver',
  'noTurnInterval',
] as const;

type TimingIssue = (typeof timingIssues)[number];

// How the recommended days stand with the moon the crops prefer: on it, the crops disagree, no day has it, or it is not known.
const moonFits = ['preferred', 'conflict', 'noMatch', 'unavailable'] as const;

type MoonFit = (typeof moonFits)[number];

export type ActivityTiming = {
  readonly regional?: DateRange;
  readonly recommended: readonly DateRange[];
  readonly suggestedDay?: string;
  readonly crops: readonly (RegionalTiming & { readonly crop: TimingCrop })[];
  /** Why there is no day. */
  readonly issue?: TimingIssue;
  readonly lunar?: MoonFit;
  readonly preference?: MoonDirection;
};

type MonthSegment = { month: number; range: DateRange };

export const isRecommendedDay = (timing: ActivityTiming, day: string): boolean =>
  timing.recommended.some((range) => includesDay(range, day));

export const isRegionalDay = (timing: ActivityTiming, day: string): boolean =>
  !!timing.regional && includesDay(timing.regional, day);

export function regionalGrowingWindow(
  { references, location }: TimingSource,
  crop: TimingCrop,
  activity: PlantingActivity,
  from: string,
): RegionalTiming {
  const months = cropCalendar({ references, profileId: regionalCalendar(references, location)?.id }, crop, [activity]);
  return { status: months.status, windows: monthRanges(monthlySegments(from), months) };
}

export function suggestedDay(range: DateRange): string {
  const days = rangeDays(range);
  const middle = (days.length - 1) / 2;
  const weekend = days.reduce<number | undefined>((nearest, day, index) => {
    if (!isWeekend(day)) return nearest;
    return nearest === undefined || Math.abs(index - middle) < Math.abs(nearest - middle) ? index : nearest;
  }, undefined);
  return utcDay(days[weekend ?? Math.floor(middle)]);
}

export function recommendActivityTiming(
  { references, location }: TimingSource,
  { crops: chosen, activity, from, readiness, allowedMonths }: TimingRequest,
): ActivityTiming {
  const unique = [...new Map(chosen.filter((crop) => crop.id).map((crop) => [cropSelectionKey(crop), crop])).values()];
  const segments = monthlySegments(from);
  const profile = regionalCalendar(references, location);
  const months = unique.map((crop) => cropCalendar({ references, profileId: profile?.id }, crop, [activity]));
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
  const limit = anniversary.getUTCFullYear() > MAX_YEAR ? LAST_DAY : utcDay(anniversary);
  const segments: MonthSegment[] = [];
  for (
    const cursor = new Date(first);
    cursor.getUTCFullYear() <= MAX_YEAR && utcDay(cursor) <= limit;
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  ) {
    const next = new Date(cursor);
    next.setUTCMonth(next.getUTCMonth() + 1, 0);
    const firstDay = utcDay(cursor),
      lastDay = utcDay(next);
    segments.push({
      month: cursor.getUTCMonth() + 1,
      range: { start: firstDay < from ? from : firstDay, end: lastDay > limit ? limit : lastDay },
    });
  }
  return segments;
}

// The months the calendar allows, joined into ranges of days.
function monthRanges(segments: readonly MonthSegment[], months: CropCalendar): DateRange[] {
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
  references: ReferenceTablesWithCrops | null,
  crops: readonly TimingCrop[],
  eligible: DateRange,
): { recommended: DateRange[]; lunar: MoonFit | undefined; preference?: MoonDirection } {
  const preferences = new Set(crops.flatMap((crop) => moonPreference(references, crop) ?? []));
  const [preference] = preferences;
  if (preferences.size > 1) return { recommended: [eligible], lunar: 'conflict' };
  if (!preference) return { recommended: [eligible], lunar: undefined };
  const days = rangeDays(eligible).map(utcDay);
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

function rangeDays(range: DateRange) {
  const first = Date.parse(range.start),
    last = Date.parse(range.end);
  return Array.from(
    { length: 1 + (last - first) / MILLIS_PER_DAY },
    (_, index) => new Date(first + index * MILLIS_PER_DAY),
  );
}

// The moon the crop, or its cultivar, is sown under; undefined means any moon.
function moonPreference(references: ReferenceTablesWithCrops | null, crop: TimingCrop): MoonDirection | undefined {
  const known = references?.plantCatalogue.crops.find((item) => item.id === crop.id);
  if (!known) return undefined;
  const cultivar = references?.plantCatalogue.cultivars?.find(
    (item) => item.id === crop.cultivarId && item.cropId === known.id,
  );
  const phase = effectiveCrop(known, cultivar).moonPreference;
  return phase === 'any' ? undefined : phase;
}
