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

export function lifecycleStatistics(
  day: string,
  events: readonly (GardenEvent & { deleted?: boolean })[],
  seedbedEvents: readonly SeedbedEvent[],
  tasks: readonly TransplantRecord[],
): LifecycleStatistics {
  const garden = bucket();
  const beds = new Map<string, Totals>();
  const areas = new Map<string, Totals>();
  const recorded = new Map(
    events.filter((event) => !event.deleted && event.status !== 'planned').map((event) => [event.id, event]),
  );
  const counted = new Set<string>();

  function atScope(bedId?: string, areaId?: string) {
    if (!bedId) return [garden];
    const bed = beds.get(bedId) ?? bucket();
    beds.set(bedId, bed);
    if (!areaId) return [garden, bed];
    const key = areaKey(bedId, areaId);
    const area = areas.get(key) ?? bucket();
    areas.set(key, area);
    return [garden, bed, area];
  }

  function add(scope: Totals, plant: SeedbedPlant, field: keyof LifecycleTotals, count: number, includeTotal = true) {
    if (!count) return;
    const key = plantSelectionKey(plant);
    const crop = scope.crops.get(key) ?? { plant, ...emptyTotals() };
    crop[field] = (crop[field] ?? 0) + count;
    if (includeTotal) scope.totals[field] = (scope.totals[field] ?? 0) + count;
    scope.crops.set(key, crop);
  }

  for (const event of recorded.values()) {
    const outcome = event.plantOutcome;
    if (!outcome || outcome.occurredOn > day) continue;
    for (const scope of atScope(event.bedId, outcome.areaId)) {
      if (outcome.kind === 'picked') scope.totals.picked++;
      for (const group of outcome.groups) {
        add(scope, group.plant, outcome.kind, outcome.kind === 'picked' ? 1 : group.count, outcome.kind !== 'picked');
        if (group.weightGrams !== null) add(scope, group.plant, 'weightGrams', group.weightGrams);
      }
    }
  }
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
    for (const scope of atScope(bedId, task.areaId || (source?.bedId === bedId ? source?.areaId : undefined))) {
      add(scope, line.plant, 'transplanted', task.completedTransplantCount);
    }
    counted.add(task.id);
  }
  for (const event of seedbedEvents) {
    const layout = event.layoutEventId && recorded.get(event.layoutEventId);
    const date = event.layoutEventId ? layout && layout.date : event.date;
    if (!date || date > day) continue;
    for (const change of event.changes) {
      if (event.kind === 'seedbed_sowing') add(garden, change.plant, 'sown', change.sown);
      if (event.kind === 'transplant' && !counted.has(event.taskId)) {
        for (const scope of atScope(change.area?.bedId || (layout ? layout.bedId : undefined), change.area?.areaId)) {
          add(scope, change.plant, 'transplanted', change.transplanted);
        }
      }
    }
  }
  const summarize = (scope = bucket()) => ({ totals: scope.totals, crops: [...scope.crops.values()] });
  return {
    ...summarize(garden),
    forScope: (bedId: string, areaId?: string) =>
      summarize(areaId ? areas.get(areaKey(bedId, areaId)) : beds.get(bedId)),
  };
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
