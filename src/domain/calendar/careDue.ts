/*
 * The care to do in a garden, worked out and never stored: for each crop that stands in an area,
 * each care rule it follows, asked when it is next due (careOccurrence.ts). Care that an activity
 * already plans is in the calendar; care the garden does not follow for a crop is left out; care
 * done or skipped counts from its day. A care done in two steps is asked a step at a time: the
 * second once the first is done, or after the planting when the first is work of the planting day.
 *
 * The occurrences are put together in rows: one for a rule and step as its crops follow it, with
 * its beds and their areas. A row holds what is due now, or what comes in one week, or what is planned for
 * one day. A rule written for a family is one row for all its crops; a crop with its own version
 * of it has its own row. See docs/activities.md, "Care after planting".
 */

import type { Activity } from '@/domain/activities/activities';
import { followedCareRules } from '@/domain/catalogue/careRules';
import { careKinds } from '@/domain/catalogue/referenceOptions';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropIdentity, CropSnapshot } from '@/domain/layout/cropSnapshot';
import { weekStart, yearOf } from '@/shared/units/days';

import type { CareMark } from './careMarks';
import { careThenDay, isCareAdvice, isPlantingDayCare, nextCareDay, plantingDayThenDay } from './careOccurrence';
import { standingCrops } from './careStanding';
import type { CareArea, StandingCrop } from './careStanding';
import { mulchReminderDay } from './mulchAdvice';

/** What the care to do is worked out from. */
export type CareSource = {
  readonly today: string;
  /** The beds of the garden as last recorded. */
  readonly beds: readonly Bed[];
  readonly rules: readonly CareRule[];
  /** The garden's activities, as a list of work has them. */
  readonly activities: readonly Activity[];
  readonly marks: readonly CareMark[];
  /** The one place whose care is asked for; the whole garden when absent. */
  readonly place?: CarePlace;
};

/** A bed, or one area of it; of the crops that stand there, those with one of `cropKeys` (cropSelectionKey) alone, when given. */
export type CarePlace = { readonly bedId: string; readonly areaId?: string; readonly cropKeys?: readonly string[] };

// When a care is: due today or before, to come, or planned by an activity.
const careStates = ['due', 'upcoming', 'planned'] as const;

/** Due today or before, to come, or planned by an activity. */
export type CareState = (typeof careStates)[number];

/** The first step of a care, or the second of one done in two. */
export type CareStepNumber = 1 | 2;

/** A bed of a row, with the areas the care is for, its crops there and the activities that plan it there. */
export type CareRowBed = {
  readonly id: string;
  readonly name: string;
  readonly areas: readonly CareArea[];
  readonly cropIds: readonly string[];
  readonly activityIds: readonly string[];
};

/** One care to do: a rule as its crops follow it, where, and when. */
export type CareRow = {
  readonly key: string;
  readonly rule: CareRule;
  /** Which step of a care done in two this is: 1 for any care done in one. */
  readonly step: CareStepNumber;
  /** The rule as first written, which activities and marks name. */
  readonly ruleId: string;
  readonly crops: readonly CropSnapshot[];
  readonly beds: readonly CareRowBed[];
  readonly state: CareState;
  /** Since when it is due, when it comes, or the day it is planned for. */
  readonly date: string;
  /** The last day this care was done for these crops, and on how many days of this year. */
  readonly lastDone?: string;
  readonly timesThisYear: number;
};

/** A care the garden does not follow, with the crops it is not followed for and their marks. */
export type CareNotFollowedRow = {
  readonly rule: CareRule;
  readonly cropIds: readonly string[];
  readonly markIds: readonly string[];
};

/** A care that is advice alone, with the crops that follow it. */
export type CareAdviceRow = { readonly rule: CareRule; readonly crops: readonly CropIdentity[] };

// A care dealt with on a day: done by an activity, or skipped. A skip names no step: it is both.
type Handled = {
  readonly ruleId: string;
  readonly cropIds: readonly string[];
  readonly bedId: string;
  readonly areaIds: readonly string[];
  readonly day: string;
  readonly step?: CareStepNumber;
};

// A rule asked of one crop in one area, and when it comes.
type Occurrence = {
  readonly standing: StandingCrop;
  readonly rule: CareRule;
  readonly ruleId: string;
  readonly step: CareStepNumber;
  readonly state: CareState;
  readonly date: string;
  readonly activityId?: string;
};

// A rule asked of one crop in one area, for one of its steps.
type Asked = Pick<Occurrence, 'standing' | 'rule' | 'ruleId' | 'step'>;

// A bed of a row while its occurrences are put together.
type BedOfRow = {
  readonly id: string;
  readonly name: string;
  readonly areas: Map<string, CareArea>;
  readonly cropIds: Set<string>;
  readonly activityIds: Set<string>;
};

type Context = Pick<CareSource, 'today'> & {
  readonly handled: readonly Handled[];
  readonly planned: readonly (Handled & { readonly id: string })[];
};

/** The care to do in the garden: what is due first, then what is planned or comes, by day. */
export function careRows(source: CareSource): CareRow[] {
  const done = doneCare(source.activities);
  const context: Context = {
    today: source.today,
    handled: [...done, ...source.marks.flatMap(skippedCare)],
    planned: plannedCare(source.activities),
  };
  const unfollowed = new Set(
    source.marks.filter(({ kind }) => kind === 'not_followed').map(({ ruleId, cropId }) => pairKey(ruleId, cropId)),
  );
  const standing = standingCrops(source.beds, source.activities).filter((crop) => standsIn(crop, source.place));
  const occurrences = standing.flatMap((standing) =>
    followedCareRules(source.rules, standing.crop).flatMap(({ rule, ruleId }) => {
      if (unfollowed.has(pairKey(ruleId, standing.crop.id))) return [];
      return stepsOf(rule).flatMap((step) => occurrenceOf({ standing, rule, ruleId, step }, context) ?? []);
    }),
  );
  const groups = new Map<string, Occurrence[]>();
  for (const occurrence of occurrences) {
    const key = JSON.stringify([occurrence.rule.id, occurrence.step, occurrence.state, bucketOf(occurrence)]);
    groups.set(key, [...(groups.get(key) ?? []), occurrence]);
  }
  return [...groups].map(([key, items]) => rowOf(key, items, { today: source.today, done })).sort(byUrgency);
}

/**
 * The advice the crops that stand in the garden, or in the place asked for, follow: the care
 * rules without days or season, which are never due, as the catalogue lists them.
 */
export function careAdvice(source: Pick<CareSource, 'beds' | 'rules' | 'activities' | 'place'>): CareAdviceRow[] {
  const rows = new Map<string, { rule: CareRule; crops: Map<string, CropSnapshot> }>();
  for (const standing of standingCrops(source.beds, source.activities)) {
    if (!standsIn(standing, source.place)) continue;
    for (const { rule } of followedCareRules(source.rules, standing.crop)) {
      if (!isCareAdvice(rule)) continue;
      const row = rows.get(rule.id) ?? { rule, crops: new Map() };
      row.crops.set(standing.crop.id, standing.crop);
      rows.set(rule.id, row);
    }
  }
  return [...rows.values()]
    .map(({ rule, crops }) => ({ rule, crops: [...crops.values()] }))
    .sort((a, b) => byCareRule(a.rule, b.rule));
}

/** The care the garden does not follow, by rule; a rule the catalogue no longer has is left out. */
export function careNotFollowed(rules: readonly CareRule[], marks: readonly CareMark[]): CareNotFollowedRow[] {
  const rows = new Map<string, { rule: CareRule; cropIds: string[]; markIds: string[] }>();
  for (const mark of marks) {
    const rule = mark.kind === 'not_followed' && rules.find(({ id }) => id === mark.ruleId);
    if (!rule) continue;
    const row = rows.get(rule.id) ?? { rule, cropIds: [], markIds: [] };
    row.cropIds.push(mark.cropId);
    row.markIds.push(mark.id);
    rows.set(rule.id, row);
  }
  return [...rows.values()].sort((a, b) => byCareRule(a.rule, b.rule));
}

/** The order of two care rules in a list: by kind, as the catalogue lists the kinds, then by name. */
export const byCareRule = (a: CareRule, b: CareRule): number =>
  careKinds.indexOf(a.kind) - careKinds.indexOf(b.kind) || a.name.localeCompare(b.name, 'en');

// Whether a crop stands in the place asked for: anywhere when none is.
function standsIn({ bed, area, crop }: StandingCrop, place: CarePlace | undefined): boolean {
  if (!place) return true;
  if (bed.id !== place.bedId || (place.areaId !== undefined && area.id !== place.areaId)) return false;
  return !place.cropKeys || place.cropKeys.includes(cropSelectionKey(crop));
}

const stepsOf = (rule: CareRule): CareStepNumber[] => (rule.then_name ? [1, 2] : [1]);

// When a step comes for a crop in an area: on the day an activity plans it, else when it is next asked.
function occurrenceOf(asked: Asked, context: Context): Occurrence | undefined {
  const activity = context.planned.find((care) => covers(care, asked));
  if (activity) return { ...asked, state: 'planned', date: activity.day, activityId: activity.id };
  const day = asked.step === 2 ? secondStepDay(asked, context) : firstStepDay(asked, context);
  return day ? { ...asked, state: day <= context.today ? 'due' : 'upcoming', date: day } : undefined;
}

function firstStepDay(asked: Asked, context: Context): string | undefined {
  const { standing, rule } = asked;
  const history = { today: context.today, planted: standing.planted, handled: handledSince(asked, context) };
  return rule.kind === 'mulch' ? mulchReminderDay(rule, standing, history) : nextCareDay(rule, history);
}

// The second step comes after the planting when the first is work of the planting day, else after
// the activity that did the first: a first step skipped, or never done, asks for no second one.
function secondStepDay(asked: Asked, context: Context): string | undefined {
  const { standing, rule } = asked;
  const handled = handledSince(asked, context);
  if (isPlantingDayCare(rule))
    return plantingDayThenDay(rule, { today: context.today, planted: standing.planted, handled });
  const first = context.handled.filter((care) => care.step === 1 && covers(care, { ...asked, step: 1 }));
  const done = latest(first.map((care) => care.day).filter((day) => !standing.planted || day >= standing.planted));
  return done && !(handled && handled >= done) ? careThenDay(rule, done) : undefined;
}

// The last day a step was done or skipped for a crop in an area since it was planted there.
function handledSince(asked: Asked, context: Context): string | undefined {
  const { planted } = asked.standing;
  const days = context.handled.filter((care) => covers(care, asked) && (!planted || care.day >= planted));
  return latest(days.map((care) => care.day));
}

function rowOf(
  key: string,
  items: readonly Occurrence[],
  { today, done }: Pick<Context, 'today'> & { done: readonly Handled[] },
): CareRow {
  const [{ rule, ruleId, step, state }] = items;
  const crops = [...new Map(items.map(({ standing }) => [standing.crop.id, standing.crop])).values()];
  const beds = new Map<string, BedOfRow>();
  for (const { standing, activityId } of items) {
    const { id, name } = standing.bed;
    const bed = beds.get(id) ?? { id, name, areas: new Map(), cropIds: new Set(), activityIds: new Set() };
    bed.areas.set(standing.area.id, standing.area);
    bed.cropIds.add(standing.crop.id);
    if (activityId) bed.activityIds.add(activityId);
    beds.set(id, bed);
  }
  const cropIds = new Set(crops.map(({ id }) => id));
  const days = done
    .filter((care) => care.ruleId === ruleId && care.step === step && care.cropIds.some((id) => cropIds.has(id)))
    .map(({ day }) => day);
  return {
    key,
    rule,
    step,
    ruleId,
    crops,
    beds: [...beds.values()].map((bed) => ({
      id: bed.id,
      name: bed.name,
      areas: [...bed.areas.values()].sort((a, b) => a.number - b.number),
      cropIds: [...bed.cropIds],
      activityIds: [...bed.activityIds],
    })),
    state,
    date: items.map(({ date }) => date).sort()[0],
    lastDone: latest(days),
    timesThisYear: new Set(days.filter((day) => yearOf(day) === yearOf(today))).size,
  };
}

// What puts occurrences of one rule and state in one row: all that is due, a day planned, a week to come.
function bucketOf({ state, date }: Occurrence): string {
  if (state === 'due') return '';
  return state === 'planned' ? date : weekStart(date);
}

function doneCare(activities: readonly Activity[]): Handled[] {
  return activities.flatMap(({ status, care, bedId, completedDate }) =>
    status === 'completed' && care && completedDate
      ? [{ ...care, step: care.step ?? 1, bedId, day: completedDate }]
      : [],
  );
}

function plannedCare(activities: readonly Activity[]): Context['planned'][number][] {
  return activities.flatMap(({ id, status, care, bedId, plannedDate }) =>
    status === 'planned' && care ? [{ ...care, step: care.step ?? 1, id, bedId, day: plannedDate }] : [],
  );
}

function skippedCare(mark: CareMark): Handled[] {
  return mark.kind === 'skipped' ? [{ ...mark, cropIds: [mark.cropId] }] : [];
}

// Whether a care dealt with, or planned, is this step of this rule for this crop in this area.
function covers(care: Handled, { standing, ruleId, step }: Asked): boolean {
  return (
    care.ruleId === ruleId &&
    (care.step === undefined || care.step === step) &&
    care.bedId === standing.bed.id &&
    care.areaIds.includes(standing.area.id) &&
    care.cropIds.includes(standing.crop.id)
  );
}

const latest = (days: readonly string[]): string | undefined => [...days].sort().at(-1);

const pairKey = (ruleId: string, cropId: string): string => JSON.stringify([ruleId, cropId]);

// What is due comes first; then by day, and on one day as the catalogue lists the rules.
function byUrgency(a: CareRow, b: CareRow): number {
  const due = Number(b.state === 'due') - Number(a.state === 'due');
  return due || a.date.localeCompare(b.date) || byCareRule(a.rule, b.rule) || a.key.localeCompare(b.key);
}
