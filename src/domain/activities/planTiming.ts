/*
 * When each row of a plan is best done. A seedbed sowing is timed backwards from the
 * transplants it supplies; a green manure cut from the day of its sowing; preparation
 * from the plantings it prepares for; a turn of an area planted a part at a time from the
 * turn before it; a mulch from the plantings of the crops it covers; any other row from the
 * calendar of its crops.
 * Nothing is timed from the catalogue until the reference data has loaded.
 */

import type { ActivityTiming } from '@/domain/advice/activityTiming';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';

import type { ActivityProposal } from './activityProposals';
import { rowProposal, sowingDestinations } from './draftActivities';
import type { DraftActivity } from './draftActivities';
import { draftActivityTiming, preparationTiming, seedbedTiming, windowTiming } from './draftActivityTiming';
import { greenManureCutWindow, greenManureMonths } from './greenManurePlan';
import { mulchTiming } from './mulchWork';
import type { MulchWorkContext } from './mulchWork';
import type { OutdoorPlanting, SowingWindows } from './planTransplants';
import type { PlannedTurn } from './planTurns';
import { combineReadiness } from './transplantReadiness';

type TimingUse = {
  readonly garden: GardenDocument;
  readonly today: string;
  readonly references: ReferenceTablesWithCrops | null;
  /** False until the reference data has loaded: only cuts and preparation are timed before that. */
  readonly loaded: boolean;
  /** Every row of the plan, shown or not. */
  readonly rows: readonly DraftActivity[];
  readonly outdoor: readonly OutdoorPlanting[];
  readonly windows: SowingWindows;
  /** The turns of the areas planted a part at a time, which are timed one after the other. */
  readonly turns: Iterable<readonly PlannedTurn[]>;
  /** A row as the activity to time: a transplant with its batch and crop filled in. */
  readonly timedActivity: (row: DraftActivity) => ActivityProposal;
  /** The day of the sowing a cut follows, empty when unknown. */
  readonly sowingDate: (id?: string) => string;
  /** What the advice on a mulch is read from. */
  readonly mulch: MulchWorkContext;
};

type Timings = ReadonlyMap<string, ActivityTiming | undefined>;

/** The timing of each row of a plan. The rows are timed once; the function returned looks one up. */
export function planTimings(use: TimingUse): (row: DraftActivity) => ActivityTiming | undefined {
  const { garden, today, references, loaded, outdoor, windows, sowingDate } = use;
  const standalone = standaloneTimings(use);
  const turns = new Map([...use.turns].flat().map(({ id, timing }) => [id, timing]));
  const transplantDestinations = new Set(
    outdoor.flatMap(({ activity }) =>
      activity.type === 'transplant' ? sowingDestinations(activity.seedbedLines ?? []).map(({ key }) => key) : [],
    ),
  );
  return (row) => {
    if (row.greenManureCut) {
      const anchor =
        sowingDate(row.greenManureCut.sowingId) || standalone.get(row.cutParentId ?? '')?.suggestedDay || '';
      const window = greenManureCutWindow(row.greenManureCut.profile, anchor);
      return window && windowTiming(window, window.start);
    }
    const activity = rowProposal(row);
    if (row.activityType === 'seedbed_sowing' && loaded) {
      const sowingWindows = [...(windows.windowsBySowing.get(row.id)?.values() ?? [])];
      const waitsForTransplant =
        windows.linkedUndatedSowings.has(row.id) ||
        (!!row.proposal &&
          sowingDestinations(row.seedbedLines ?? []).some(({ key }) => transplantDestinations.has(key)));
      const readiness =
        combineReadiness(sowingWindows) ?? (waitsForTransplant ? { windows: [], pending: true } : undefined);
      return seedbedTiming(garden, activity, references, { from: today, readiness });
    }
    return (
      turns.get(row.id) ??
      standalone.get(row.id) ??
      (row.proposal ? preparationTiming(activity, outdoor, today) : undefined) ??
      mulchTiming(activity, use.mulch, today)
    );
  };
}

// Each row timed on its own, from the calendar of its crops.
function standaloneTimings({ garden, today, references, loaded, rows, timedActivity }: TimingUse): Timings {
  return new Map(
    rows.map((row) => [
      row.id,
      loaded
        ? draftActivityTiming(garden, timedActivity(row), references, {
            from: today,
            allowedMonths: row.greenManureDraft && greenManureMonths[row.greenManureDraft.profile],
          })
        : undefined,
    ]),
  );
}
