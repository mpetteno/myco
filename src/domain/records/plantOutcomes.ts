/*
 * What became of plants (picked, harvested, dead) and the counts drawn from the records: sown,
 * transplanted, harvested, lost, picked, and weight in grams. Pickings count records, harvests
 * and losses count plants, and a transplant counts once, from its task or else its seedbed event.
 * See docs/activities.md, "Record pickings, harvests and plant losses".
 */

import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import type { PlantPoint, PlantSnapshot } from '@/domain/layout/plantingPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { SeedbedEvent, SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedPlant } from '@/domain/seedbed/seedbed';
import type { Mutable } from '@/shared/types/mutable';

import type { GardenEvent } from './gardenHistory';

export type PlantOutcomeKind = 'picked' | 'harvested' | 'dead';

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
};

type PlantOutcomeGroup = { readonly plant: SeedbedPlant; readonly count: number; readonly weightGrams: number | null };

export type PlantOutcome = Pick<PlantOutcomeInput, 'areaId' | 'kind' | 'occurredOn'> & {
  readonly groups: readonly PlantOutcomeGroup[];
};

export type SavePlantOutcome = (bedId: string, outcome: PlantOutcomeInput) => Promise<void>;

/** The heaviest weight one crop of a record may carry, in grams. The database refuses more. */
export const MAX_HARVEST_GRAMS = 1_000_000_000;

/** A row area whose plants can be given an outcome, with the position of each plant. */
export type OutcomeLayout = {
  readonly area: PatternRowArea;
  readonly points: readonly (PlantPoint & { readonly positionId: string; readonly plant: PlantSnapshot })[];
};

type LifecycleTotals = {
  readonly sown: number;
  readonly transplanted: number;
  readonly harvested: number;
  readonly dead: number;
  readonly picked: number;
  readonly weightGrams: number | null;
};

type TransplantRecord = {
  readonly id: string;
  readonly activityType: string;
  readonly status: string;
  readonly completionEventId?: string;
  readonly completedTransplantCount?: number;
  readonly seedbedPlan?: readonly SeedbedPlanLine[];
  readonly bedId?: string;
  readonly areaId?: string;
};

type CropTotals = LifecycleTotals & { readonly plant: SeedbedPlant };

// The counts of one garden, bed or area while the records are added up.
type Totals = { totals: Mutable<LifecycleTotals>; crops: Map<string, Mutable<CropTotals>> };

// Every count while the records are added up: the garden's, each bed's and each area's.
type Tally = { garden: Totals; beds: Map<string, Totals>; areas: Map<string, Totals> };

// What the counting reads: the day, the records that happened, and where the counts go.
type Records = {
  readonly day: string;
  readonly recorded: ReadonlyMap<string, GardenEvent & { deleted?: boolean }>;
  readonly tally: Tally;
};

/** Plant counts for one bed or area. */
export type ScopedPlantStatistics = { readonly totals: LifecycleTotals; readonly crops: readonly CropTotals[] };

/** Plant counts for the whole garden, and for any bed or area of it. */
export type LifecycleStatistics = ScopedPlantStatistics & {
  readonly forScope: (bedId: string, areaId?: string) => ScopedPlantStatistics;
};

export function plantOutcomeFromRecord(value: unknown, date: string): PlantOutcome | undefined {
  if (!value) return;
  const outcome = value as PlantOutcome | (Pick<PlantOutcome, 'areaId' | 'kind'> & PlantOutcomeGroup);
  if ('groups' in outcome) return outcome;
  const { areaId, kind, plant, count, weightGrams } = outcome;
  return { areaId, kind, occurredOn: date, groups: [{ plant, count, weightGrams }] };
}

export function outcomeLayout(bed: Bed, areaId: string): OutcomeLayout | undefined {
  const rows = rowAreas(bed.areaPlan);
  const index = rows.findIndex((area) => area.id === areaId);
  if (!bed.areaPlan || index < 0) return;
  const area = rows[index];
  const preview = previewPlanting(bed.areaPlan, bed);
  if (preview.error) return;
  const points = preview.points.flatMap((point) =>
    point.areaIndex === index && point.positionId
      ? [{ ...point, positionId: point.positionId, plant: point.plant ?? patternComponents(area.pattern)[0].plant }]
      : [],
  );
  return { area, points };
}

/** Plant counts on a day: outcomes and sowings up to it, and each transplant once. */
export function lifecycleStatistics(
  day: string,
  events: readonly (GardenEvent & { deleted?: boolean })[],
  seedbedEvents: readonly SeedbedEvent[],
  tasks: readonly TransplantRecord[],
): LifecycleStatistics {
  const tally: Tally = { garden: bucket(), beds: new Map(), areas: new Map() };
  const recorded = new Map(
    events.filter((event) => !event.deleted && event.status !== 'planned').map((event) => [event.id, event]),
  );
  const records = { day, recorded, tally };
  addOutcomes(records);
  const counted = addTaskTransplants(records, tasks);
  addSeedbedEvents(records, seedbedEvents, counted);
  const summarize = (scope = bucket()) => ({ totals: scope.totals, crops: [...scope.crops.values()] });
  return {
    ...summarize(tally.garden),
    forScope: (bedId: string, areaId?: string) =>
      summarize(areaId ? tally.areas.get(areaKey(bedId, areaId)) : tally.beds.get(bedId)),
  };
}

// The outcomes recorded up to the day, in the garden, its bed and its area.
function addOutcomes({ day, recorded, tally }: Records): void {
  for (const event of recorded.values()) {
    const outcome = event.plantOutcome;
    if (!outcome || outcome.occurredOn > day) continue;
    for (const scope of atScope(tally, event.bedId, outcome.areaId)) addOutcome(scope, outcome);
  }
}

// A picking counts once in the totals and once per crop; harvests and losses count plants.
function addOutcome(scope: Totals, outcome: PlantOutcome): void {
  if (outcome.kind === 'picked') scope.totals.picked++;
  for (const group of outcome.groups) {
    if (outcome.kind === 'picked') addToCrop(scope, group.plant, 'picked', 1);
    else addCount(scope, group.plant, outcome.kind, group.count);
    if (group.weightGrams !== null) addCount(scope, group.plant, 'weightGrams', group.weightGrams);
  }
}

// The completed transplant tasks up to the day; returns the ids of the tasks counted.
function addTaskTransplants({ day, recorded, tally }: Records, tasks: readonly TransplantRecord[]): Set<string> {
  const counted = new Set<string>();
  for (const task of tasks) {
    const event = task.completionEventId && recorded.get(task.completionEventId);
    const line = task.seedbedPlan?.[0];
    if (
      task.activityType !== 'transplant' ||
      task.status !== 'completed' ||
      !event ||
      event.date > day ||
      task.completedTransplantCount === undefined ||
      !line
    )
      continue;
    const source = line.sources?.length === 1 ? line.sources[0] : undefined;
    const bedId = task.bedId || source?.bedId || event.bedId;
    const scopes = atScope(tally, bedId, task.areaId || (source?.bedId === bedId ? source?.areaId : undefined));
    for (const scope of scopes) addCount(scope, line.plant, 'transplanted', task.completedTransplantCount);
    counted.add(task.id);
  }
  return counted;
}

// Seedbed sowings count for the garden only; a seedbed transplant counts when no task counted it.
function addSeedbedEvents(
  { day, recorded, tally }: Records,
  seedbedEvents: readonly SeedbedEvent[],
  counted: ReadonlySet<string>,
): void {
  for (const event of seedbedEvents) {
    const layout = event.layoutEventId && recorded.get(event.layoutEventId);
    const date = event.layoutEventId ? layout && layout.date : event.date;
    if (!date || date > day) continue;
    for (const change of event.changes) {
      if (event.kind === 'seedbed_sowing') addCount(tally.garden, change.plant, 'sown', change.sown);
      if (event.kind !== 'transplant' || counted.has(event.taskId)) continue;
      const scopes = atScope(tally, change.area?.bedId || (layout ? layout.bedId : undefined), change.area?.areaId);
      for (const scope of scopes) addCount(scope, change.plant, 'transplanted', change.transplanted);
    }
  }
}

// The garden, and the bed and area when given, creating their counts on first use.
function atScope({ garden, beds, areas }: Tally, bedId?: string, areaId?: string): Totals[] {
  if (!bedId) return [garden];
  const bed = beds.get(bedId) ?? bucket();
  beds.set(bedId, bed);
  if (!areaId) return [garden, bed];
  const key = areaKey(bedId, areaId);
  const area = areas.get(key) ?? bucket();
  areas.set(key, area);
  return [garden, bed, area];
}

// Adds to a crop's count and to the scope's total.
function addCount(scope: Totals, plant: SeedbedPlant, field: keyof LifecycleTotals, count: number): void {
  if (!count) return;
  addToCrop(scope, plant, field, count);
  scope.totals[field] = (scope.totals[field] ?? 0) + count;
}

// Adds to a crop's count only.
function addToCrop(scope: Totals, plant: SeedbedPlant, field: keyof LifecycleTotals, count: number): void {
  if (!count) return;
  const key = plantSelectionKey(plant);
  const crop = scope.crops.get(key) ?? { plant, ...emptyTotals() };
  crop[field] = (crop[field] ?? 0) + count;
  scope.crops.set(key, crop);
}

const emptyTotals = (): LifecycleTotals => ({
  sown: 0,
  transplanted: 0,
  harvested: 0,
  dead: 0,
  picked: 0,
  weightGrams: null,
});

const bucket = (): Totals => ({ totals: emptyTotals(), crops: new Map() });

const areaKey = (bedId: string, areaId: string) => JSON.stringify([bedId, areaId]);
