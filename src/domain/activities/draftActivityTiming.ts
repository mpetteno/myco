/*
 * When a draft activity should be done. Sowing, planting and transplanting take their days from
 * the regional calendar. Ground preparation is dated from the earliest transplant on the ground
 * it prepares, or from the earliest sowing in place when nothing is transplanted there.
 * See docs/suggestions.md, "Choosing an activity date".
 */

import { recommendActivityTiming, suggestedDay } from '@/domain/advice/activityTiming';
import type {
  ActivityTiming,
  DateRange,
  PlantingActivity,
  ReadinessConstraint,
  TimingPlant,
} from '@/domain/advice/activityTiming';
import { areaPlants } from '@/domain/advice/groundHistory';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';

import { isPreparationActivity } from './activityTitle';
import type { ActivityReview, Suggestion } from './draftActivityPlan';
import { preparationWindows } from './preparation';

/** The first day an activity may fall on, and what else limits its date. */
export type TimingOptions = {
  readonly from: string;
  /** The windows a seedbed sowing must leave its plants ready in. */
  readonly readiness?: ReadinessConstraint;
  /** The only months the activity may fall in, as a green manure's sowing months. */
  readonly allowedMonths?: readonly number[];
};

export function plantingActivity(row: Suggestion): PlantingActivity | undefined {
  if (row.type === 'seedbed_sowing' || row.type === 'transplant') return row.type;
  if (row.type === 'planting' && !row.changes?.some((change) => change.facet === 'crop' && change.after === null))
    return 'direct_sowing';
}

export function activityPlants(garden: GardenDocument, row: Suggestion): TimingPlant[] {
  if (row.type === 'seedbed_sowing' || row.type === 'transplant')
    return row.seedbedPlan?.map((line) => line.plant) ?? [];
  if (row.type !== 'planting') return [];
  return garden.beds
    .filter((bed) => !row.bedId || row.bedId === bed.id)
    .flatMap((bed) =>
      areaPlanFromBed(bed)
        .areas.filter((area) => !row.areaId || row.areaId === area.id)
        .flatMap(areaPlants),
    );
}

export function draftActivityTiming(
  garden: GardenDocument,
  row: Suggestion,
  references: ReferenceData | null,
  { from, readiness, allowedMonths }: TimingOptions,
): ActivityTiming | undefined {
  const activity = plantingActivity(row);
  return activity
    ? recommendActivityTiming(
        { references, location: garden.location },
        { plants: activityPlants(garden, row), activity, from, readiness, allowedMonths },
      )
    : undefined;
}

export function windowTiming(window: DateRange, preferred = suggestedDay(window)): ActivityTiming {
  return { recommended: [window], suggestedDay: preferred, crops: [] };
}

export function preparationTiming(
  row: Suggestion,
  outdoor: readonly { activity: Suggestion; date: string }[],
  today: string,
): ActivityTiming | undefined {
  if (!isPreparationActivity(row.type)) return undefined;
  const scopes =
    row.type === 'prepare_ground' && row.bedId
      ? [{ bedId: row.bedId, areaId: row.areaId ?? null }]
      : (row.changes ?? [])
          .filter(
            (change) =>
              change.facet === 'area' ||
              change.facet === 'prepare-area' ||
              (change.facet === 'bed' && change.before == null),
          )
          .map((change) => ({ bedId: change.bed, areaId: change.area }));
  if (!scopes.length && row.bedId && !row.changes?.length)
    scopes.push({
      bedId: row.bedId,
      areaId: row.areaId ?? null,
    });
  const matching = outdoor.filter(({ activity }) =>
    scopes.some(
      (scope) =>
        scope.bedId === activity.bedId && (!scope.areaId || !activity.areaId || scope.areaId === activity.areaId),
    ),
  );
  const transplants = matching.filter(({ activity }) => activity.type === 'transplant');
  const date = (transplants.length ? transplants : matching)
    .map((anchor) => anchor.date)
    .filter(Boolean)
    .sort()[0];
  const [window] = date ? preparationWindows([{ start: date, end: date }], today) : [];
  return window && windowTiming(window);
}

export function seedbedTiming(
  garden: GardenDocument,
  row: Suggestion,
  references: ReferenceData | null,
  { from: today, readiness }: Omit<TimingOptions, 'allowedMonths'>,
): ActivityTiming | undefined {
  const timing = draftActivityTiming(garden, row, references, { from: today, readiness });
  if (
    !timing ||
    !readiness ||
    readiness.pending ||
    timing.issue !== 'incompleteWindow' ||
    timing.crops.some((crop) => crop.status !== 'unknown')
  )
    return timing;
  const start = readiness.windows
    .map((window) => window.start)
    .sort()
    .at(-1);
  const end = readiness.windows.map((window) => window.end).sort()[0];
  if (!start || !end || end < today || end < start) return { ...timing, issue: 'noReadinessOverlap' as const };
  return {
    ...timing,
    ...windowTiming({ start: start < today ? today : start, end }),
    crops: timing.crops,
    issue: undefined,
  };
}

export function needsGroundPreparation(review: ActivityReview, row: Suggestion): boolean {
  if (row.type !== 'planting' && row.type !== 'transplant') return false;
  return [...review.proposals, ...review.related.filter((activity) => activity.status === 'planned')].some(
    (activity) =>
      activity.type === 'layout' &&
      activity.changes?.some(
        (change) =>
          change.facet === 'garden' ||
          (change.bed === row.bedId && (!change.area || !row.areaId || change.area === row.areaId)),
      ),
  );
}

export function seedbedShortages(
  row: Suggestion,
  events: readonly SeedbedEvent[] | undefined,
  today: string,
): { plant: TimingPlant; needed: number; available: number }[] {
  if (row.type !== 'transplant' || !events || !row.seedbedPlan?.length) return [];
  const balance = new Map(remainingInSeedbed(events, today).map((entry) => [entry.key, entry.count]));
  const needed = new Map<string, { plant: TimingPlant; needed: number }>();
  for (const { plant, planned } of row.seedbedPlan) {
    const key = plantSelectionKey(plant);
    const previous = needed.get(key);
    needed.set(key, { plant, needed: planned + (previous?.needed ?? 0) });
  }
  return [...needed].flatMap(([key, crop]) => {
    const available = balance.get(key) ?? 0;
    return available < crop.needed ? [{ ...crop, available }] : [];
  });
}
