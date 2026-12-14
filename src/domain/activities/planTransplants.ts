/*
 * The plantings of a plan that go outdoors, and how each transplant gets its plants: which
 * seedbed sowings can supply each of its crops, which one is chosen, and when to sow for
 * the day it is planned. A sowing takes its windows from the transplants it is chosen for.
 */

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';

import type { RelatedActivity, Suggestion } from './draftActivityPlan';
import { plantingActivity } from './draftActivityTiming';
import { rowActivity, transplantSupplyLines } from './plannerRows';
import type { PlannerRow } from './plannerRows';
import type { PositionPlan } from './planPositions';
import { homeGrownCount } from './transplantPositions';
import { sowingWindowsForTransplant, transplantBatches } from './transplantReadiness';
import type { PlannedSowing, SowingWindow, TransplantSupply } from './transplantReadiness';

/** A transplant or a direct sowing of the plan with its day: drafted, scheduled or done. */
export type OutdoorPlanting = {
  readonly id: string;
  readonly activity: Suggestion | RelatedActivity;
  readonly date: string;
};

/** How one transplant gets its plants: the supply of each crop and destination, and when to sow each crop. */
export type TransplantPlan = {
  readonly date: string;
  readonly batches: readonly TransplantSupply[];
  readonly windows: readonly SowingWindow[];
  readonly plants: ReadonlyMap<string, SeedbedPlanLine['plant']>;
};

/** The sowing windows each sowing was chosen for, and the sowings chosen for a transplant that has no window. */
export type SowingWindows = {
  readonly windowsBySowing: ReadonlyMap<string, ReadonlyMap<string, SowingWindow>>;
  readonly linkedUndatedSowings: ReadonlySet<string>;
};

type TransplantSupplies = {
  /** Every crop of the garden that can be transplanted, one line for each destination. */
  readonly options: readonly SeedbedPlanLine[];
  /** The sowing chosen by hand, by transplant id and then by supply key. */
  readonly selections: Readonly<Record<string, Record<string, string>>>;
  readonly visibleSowings: readonly PlannedSowing[];
  readonly hiddenSowings: readonly PlannedSowing[];
  readonly references: ReferenceData | null;
  readonly loaded: boolean;
};

/** The transplant options of a bed, or of one of its areas. */
export function transplantOptionsIn(
  options: readonly SeedbedPlanLine[],
  { bedId, areaId }: Pick<Suggestion, 'bedId' | 'areaId'>,
): SeedbedPlanLine[] {
  return options.filter(
    ({ sources: [source] }) => (!bedId || source.bedId === bedId) && (!areaId || source.areaId === areaId),
  );
}

/**
 * The transplant a row stands for when it is timed and supplied: with the batch of its position plan, or, added by
 * hand (`manual`) without lines of its own, with the options of its scope.
 */
export function timedTransplant(
  row: PlannerRow,
  batch: PositionPlan['batch'] | undefined,
  manual: boolean,
  options: readonly SeedbedPlanLine[],
): Suggestion {
  const activity = rowActivity(row);
  if (batch) return { ...activity, transplantBatch: batch, seedbedPlan: transplantSupplyLines(row.seedbedPlan, batch) };
  return manual && !activity.seedbedPlan?.length
    ? {
        ...activity,
        seedbedPlan: transplantOptionsIn(options, activity).filter(
          (line) => !row.transplantCropKey || plantSelectionKey(line.plant) === row.transplantCropKey,
        ),
      }
    : activity;
}

/** The transplants and direct sowings among the rows and the scheduled or done activities. A row whose batch has no position has no day. */
export function outdoorPlantings(
  rows: readonly PlannerRow[],
  committed: readonly RelatedActivity[],
  activityOf: (row: PlannerRow) => Suggestion,
): OutdoorPlanting[] {
  return [
    ...rows.map((row) => {
      const activity = activityOf(row);
      return { id: row.id, activity, date: activity.transplantBatch?.positions.length === 0 ? '' : row.plannedDate };
    }),
    ...committed.map((row) => ({
      id: row.id,
      activity: row.transplantBatch
        ? {
            ...row,
            seedbedPlan: transplantSupplyLines(
              row.seedbedPlan,
              row.transplantBatch,
              row.completedTransplantSeedbedCount,
            ),
          }
        : row,
      date: row.completedDate ?? row.date,
    })),
  ].filter(({ activity }) => ['transplant', 'direct_sowing'].includes(plantingActivity(activity) ?? ''));
}

/** The seedbed sowings among the rows and the scheduled or done activities, each with its day and lines. */
export function seedbedSowings(rows: readonly PlannerRow[], committed: readonly RelatedActivity[]): PlannedSowing[] {
  return [
    ...rows.flatMap((row) =>
      row.activityType === 'seedbed_sowing' && row.seedbedPlan?.length
        ? [{ id: row.id, date: row.plannedDate, title: row.title, lines: row.seedbedPlan, batchId: row.sowingBatchId }]
        : [],
    ),
    ...committed.flatMap((row) =>
      row.type === 'seedbed_sowing' && row.seedbedPlan?.length
        ? [
            {
              id: row.id,
              date: row.completedDate ?? row.date,
              title: row.title,
              lines: row.seedbedPlan,
              batchId: row.sowingBatchId,
            },
          ]
        : [],
    ),
  ];
}

/** The plan of every transplant that takes plants from the seedbed, by its id. A hidden sowing supplies a crop only where no visible one is chosen or has to be. */
export function transplantSupplyPlans(
  outdoor: readonly OutdoorPlanting[],
  { options, selections: chosen, visibleSowings, hiddenSowings, references, loaded }: TransplantSupplies,
): Map<string, TransplantPlan> {
  return new Map(
    outdoor.flatMap(({ id, activity, date }) => {
      if (
        activity.type !== 'transplant' ||
        (activity.transplantBatch && homeGrownCount(activity.transplantBatch) === 0)
      )
        return [];
      const lines = activity.seedbedPlan?.length ? activity.seedbedPlan : transplantOptionsIn(options, activity);
      if (
        !lines.some(
          (line) => !activity.transplantCropKey || plantSelectionKey(line.plant) === activity.transplantCropKey,
        )
      )
        return [];
      const explicit = activity.transplantBatch;
      const linked = explicit ? explicit.sowingBatchId : undefined;
      const choice = { selections: chosen[id] ?? {}, referencesLoaded: loaded, explicitBatchId: linked };
      const currentBatches = explicit && !linked ? [] : transplantBatches(lines, visibleSowings, references, choice);
      const draftBatches = (
        explicit && !linked ? [] : transplantBatches(lines, hiddenSowings, references, choice)
      ).filter(
        (batch) =>
          !currentBatches.some(
            (current) => current.key === batch.key && (current.selected || current.requiresSelection),
          ),
      );
      const batches = [
        ...currentBatches.filter((batch) => !draftBatches.some((draft) => draft.key === batch.key)),
        ...draftBatches,
      ];
      const windows = loaded ? sowingWindowsForTransplant(date, lines, references) : [];
      const plants = new Map(lines.map(({ plant }) => [plantSelectionKey(plant), plant]));
      return [[id, { date, batches, windows, plants }] as const];
    }),
  );
}

export function sowingWindowsOf(plans: ReadonlyMap<string, TransplantPlan>): SowingWindows {
  const windowsBySowing = new Map<string, Map<string, SowingWindow>>();
  const linkedUndatedSowings = new Set<string>();
  for (const { batches, windows } of plans.values()) {
    for (const batch of batches) {
      if (!batch.selected) continue;
      const crop = plantSelectionKey(batch.plant);
      const window = windows.find((value) => plantSelectionKey(value.plant) === crop);
      if (!window) {
        linkedUndatedSowings.add(batch.selected.id);
        continue;
      }
      const sowingWindows = windowsBySowing.get(batch.selected.id) ?? new Map<string, SowingWindow>();
      sowingWindows.set(JSON.stringify([crop, window.transplantDate]), window);
      windowsBySowing.set(batch.selected.id, sowingWindows);
    }
  }
  return { windowsBySowing, linkedUndatedSowings };
}
