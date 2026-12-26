/*
 * What became of plants (picked, harvested, dead) and the counts drawn from the records: sown,
 * transplanted, harvested, lost, picked, and weight in grams. Pickings count records, harvests
 * and losses count plants, and a transplant counts once, from its activity or else its seedbed event.
 * See docs/activities.md, "Record pickings, harvests and plant losses".
 */

import type { ActivityType, ActivityStatus } from '@/domain/activities/activities';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { areaKey, rowAreas } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { SeedbedEvent, SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedCrop } from '@/domain/seedbed/seedbed';
import type { Mutable } from '@/shared/types/mutable';

import type { GardenRecord } from './records';

/** What an outcome records of its plants, in the order the tools offer them. */
export const plantOutcomeKinds = ['picked', 'harvested', 'dead'] as const;

export type PlantOutcomeKind = (typeof plantOutcomeKinds)[number];

export type PlantOutcomeGroupInput = {
  readonly cropKey: string;
  readonly positions: readonly string[];
  readonly weightGrams: number | null;
};

export type PlantOutcomeInput = {
  readonly areaId: string;
  readonly kind: PlantOutcomeKind;
  readonly occurredOn: string;
  readonly notes: string;
  readonly groups: readonly PlantOutcomeGroupInput[];
  /** The paths of the photos sent with it. */
  readonly photoPaths?: readonly string[];
};

type PlantOutcomeGroup = { readonly crop: SeedbedCrop; readonly count: number; readonly weightGrams: number | null };

export type PlantOutcome = Pick<PlantOutcomeInput, 'areaId' | 'kind' | 'occurredOn'> & {
  readonly groups: readonly PlantOutcomeGroup[];
};

/** The heaviest weight one crop of a record may carry, in grams. The database refuses more. */
export const MAX_HARVEST_GRAMS = 1_000_000_000;

/** A row area whose plants can be given an outcome, with the position of each plant. */
export type OutcomeLayout = {
  readonly area: PatternRowArea;
  readonly points: readonly PatternPoint[];
};

type LifecycleTotals = {
  readonly sown: number;
  readonly transplanted: number;
  readonly harvested: number;
  readonly dead: number;
  readonly picked: number;
  readonly weightGrams: number | null;
};

type CompletedTransplant = {
  readonly id: string;
  readonly activityType: ActivityType;
  readonly status: ActivityStatus;
  readonly completionRecordId?: string;
  readonly completedTransplantCount?: number;
  readonly seedbedLines?: readonly SeedbedLine[];
  readonly bedId?: string;
  readonly areaId?: string;
};

type CropTotals = LifecycleTotals & { readonly crop: SeedbedCrop };

// The counts of one garden, bed or area while the records are added up.
type Counts = { overall: Mutable<LifecycleTotals>; crops: Map<string, Mutable<CropTotals>> };

// Every count while the records are added up: the garden's, each bed's and each area's.
type Tally = { garden: Counts; beds: Map<string, Counts>; areas: Map<string, Counts> };

// What the counting reads: the day, the records that happened, and where the counts go.
type Counting = {
  readonly day: string;
  readonly recorded: ReadonlyMap<string, GardenRecord & { deleted?: boolean }>;
  readonly tally: Tally;
};

/** Plant counts for one bed or area. */
export type ScopedPlantStatistics = { readonly totals: LifecycleTotals; readonly crops: readonly CropTotals[] };

/** Plant counts for the whole garden, and for any bed or area of it. */
export type LifecycleStatistics = ScopedPlantStatistics & {
  readonly forScope: (bedId: string, areaId?: string) => ScopedPlantStatistics;
};

export function outcomeLayout(bed: Bed, areaId: string): OutcomeLayout | undefined {
  const area = rowAreas(bed.areaPlan).find((row) => row.id === areaId);
  const preview = previewPlan(bed.areaPlan, bed);
  if (!area || preview.error) return;
  return { area, points: preview.areas.get(areaId)?.points ?? [] };
}

/** Plant counts on a day: outcomes and sowings up to it, and each transplant once. */
export function lifecycleStatistics(
  day: string,
  records: readonly (GardenRecord & { deleted?: boolean })[],
  seedbedEvents: readonly SeedbedEvent[],
  activities: readonly CompletedTransplant[],
): LifecycleStatistics {
  const tally: Tally = { garden: emptyCounts(), beds: new Map(), areas: new Map() };
  const recorded = new Map(
    records.filter((record) => !record.deleted && record.status !== 'planned').map((record) => [record.id, record]),
  );
  const counting = { day, recorded, tally };
  addOutcomes(counting);
  const counted = addActivityTransplants(counting, activities);
  addSeedbedEvents(counting, seedbedEvents, counted);
  const summarize = (scope = emptyCounts()) => ({ totals: scope.overall, crops: [...scope.crops.values()] });
  return {
    ...summarize(tally.garden),
    forScope: (bedId: string, areaId?: string) =>
      summarize(areaId ? tally.areas.get(areaKey({ bedId, areaId })) : tally.beds.get(bedId)),
  };
}

// The outcomes recorded up to the day, in the garden, its bed and its area.
function addOutcomes({ day, recorded, tally }: Counting): void {
  for (const record of recorded.values()) {
    const outcome = record.plantOutcome;
    if (!outcome || outcome.occurredOn > day) continue;
    for (const scope of atScope(tally, record.bedId, outcome.areaId)) addOutcome(scope, outcome);
  }
}

// A picking counts once in the totals and once per crop; harvests and losses count plants.
function addOutcome(scope: Counts, outcome: PlantOutcome): void {
  if (outcome.kind === 'picked') scope.overall.picked++;
  for (const group of outcome.groups) {
    if (outcome.kind === 'picked') addToCrop(scope, group.crop, 'picked', 1);
    else addCount(scope, group.crop, outcome.kind, group.count);
    if (group.weightGrams !== null) addCount(scope, group.crop, 'weightGrams', group.weightGrams);
  }
}

// The completed transplant activities up to the day; returns the ids of the activities counted.
function addActivityTransplants(
  { day, recorded, tally }: Counting,
  activities: readonly CompletedTransplant[],
): Set<string> {
  const counted = new Set<string>();
  for (const activity of activities) {
    const record = activity.completionRecordId && recorded.get(activity.completionRecordId);
    const line = activity.seedbedLines?.[0];
    if (
      activity.activityType !== 'transplant' ||
      activity.status !== 'completed' ||
      !record ||
      record.date > day ||
      activity.completedTransplantCount === undefined ||
      !line
    )
      continue;
    const source = line.sources?.length === 1 ? line.sources[0] : undefined;
    const bedId = activity.bedId || source?.bedId || record.bedId;
    const scopes = atScope(tally, bedId, activity.areaId || (source?.bedId === bedId ? source?.areaId : undefined));
    for (const scope of scopes) addCount(scope, line.crop, 'transplanted', activity.completedTransplantCount);
    counted.add(activity.id);
  }
  return counted;
}

// Seedbed sowings count for the garden only; a seedbed transplant counts when no activity counted it.
function addSeedbedEvents(
  { day, recorded, tally }: Counting,
  seedbedEvents: readonly SeedbedEvent[],
  counted: ReadonlySet<string>,
): void {
  for (const event of seedbedEvents) {
    const layout = event.layoutRecordId && recorded.get(event.layoutRecordId);
    const date = event.layoutRecordId ? layout && layout.date : event.date;
    if (!date || date > day) continue;
    for (const change of event.changes) {
      if (event.kind === 'seedbed_sowing') addCount(tally.garden, change.crop, 'sown', change.sown);
      if (event.kind !== 'transplant' || counted.has(event.activityId)) continue;
      const scopes = atScope(tally, change.area?.bedId || (layout ? layout.bedId : undefined), change.area?.areaId);
      for (const scope of scopes) addCount(scope, change.crop, 'transplanted', change.transplanted);
    }
  }
}

// The garden, and the bed and area when given, creating their counts on first use.
function atScope({ garden, beds, areas }: Tally, bedId?: string, areaId?: string): Counts[] {
  if (!bedId) return [garden];
  const bed = beds.get(bedId) ?? emptyCounts();
  beds.set(bedId, bed);
  if (!areaId) return [garden, bed];
  const key = areaKey({ bedId, areaId });
  const area = areas.get(key) ?? emptyCounts();
  areas.set(key, area);
  return [garden, bed, area];
}

// Adds to a crop's count and to the scope's total.
function addCount(scope: Counts, crop: SeedbedCrop, field: keyof LifecycleTotals, count: number): void {
  if (!count) return;
  addToCrop(scope, crop, field, count);
  scope.overall[field] = (scope.overall[field] ?? 0) + count;
}

// Adds to a crop's count only.
function addToCrop(scope: Counts, crop: SeedbedCrop, field: keyof LifecycleTotals, count: number): void {
  if (!count) return;
  const key = cropSelectionKey(crop);
  const totals = scope.crops.get(key) ?? { crop, ...emptyTotals() };
  totals[field] = (totals[field] ?? 0) + count;
  scope.crops.set(key, totals);
}

const emptyTotals = (): LifecycleTotals => ({
  sown: 0,
  transplanted: 0,
  harvested: 0,
  dead: 0,
  picked: 0,
  weightGrams: null,
});

const emptyCounts = (): Counts => ({ overall: emptyTotals(), crops: new Map() });
