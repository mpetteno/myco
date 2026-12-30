/*
 * The turns of every area of a plan that is planted a part at a time: those done, those on the
 * calendar and those the plan still has rows for, each with its plants and when it is best planted.
 * See docs/activities.md, "Staggered planting".
 */

import { recommendActivityTiming } from '@/domain/advice/activityTiming';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { successionDays } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { AreaScope } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { Succession } from '@/domain/layout/succession';

import type { ActivityReview, Turn } from './activityProposals';
import { cropTurns, transplantDay } from './cropTurns';
import type { CropTurns } from './cropTurns';
import { positionCropScopeKey } from './draftActivities';
import type { DraftActivity } from './draftActivities';
import type { PositionPlan } from './planPositions';
import { transplantArea } from './transplantPositions';
import { turnTimings } from './turnTiming';

// How far a turn is: a row of the draft, an activity on the calendar, or done.
const turnStatuses = ['draft', 'planned', 'completed'] as const;

/** How far a turn of a plan is: still a row of the draft, on the calendar, or done. */
export type TurnStatus = (typeof turnStatuses)[number];

/** One turn of a plan: `id` is that of its row, or of its activity once it is on the calendar. */
export type PlannedTurn = Turn & {
  readonly id: string;
  readonly status: TurnStatus;
  /** The day it was done, is scheduled for or was given in the plan; empty while it has none. */
  readonly day: string;
  readonly plants: number;
  /** When it is best planted; nothing until the catalogue has loaded. */
  readonly timing?: ActivityTiming;
};

type TurnsUse = {
  readonly garden: GardenDocument;
  readonly review: ActivityReview;
  readonly rows: readonly DraftActivity[];
  readonly positionPlans: ReadonlyMap<string, PositionPlan>;
  readonly references: ReferenceTablesWithCrops | null;
  /** False until the reference data has loaded: no turn is timed before that. */
  readonly loaded: boolean;
  readonly today: string;
};

/** The turns of each crop, first to last, by the area and crop they are for (`positionCropScopeKey`). */
export function plannedTurns(use: TurnsUse): Map<string, readonly PlannedTurn[]> {
  return new Map(
    use.garden.beds.flatMap((bed) =>
      rowAreas(bed.areaPlan).flatMap((area) =>
        area.succession ? areaTurnLists({ bedId: bed.id, areaId: area.id }, area.succession, use) : [],
      ),
    ),
  );
}

// The turns of each crop of an area. An area that cannot be laid out has none.
function areaTurnLists(
  scope: AreaScope,
  { intervalDays }: Succession,
  use: TurnsUse,
): (readonly [string, readonly PlannedTurn[]])[] {
  const layout = transplantArea(use.garden, scope);
  if (!layout) return [];
  const crops = patternComponents(layout.area.pattern).map(({ crop }) => crop);
  const days = intervalDays ?? (use.references && successionDays(use.references, crops));
  return [...new Map(crops.map((crop) => [cropSelectionKey(crop), crop])).values()].flatMap((crop) => {
    const turns = cropTurns(layout, cropSelectionKey(crop), use.review, scope);
    return turns ? [[cropKeyIn(scope, crop), withTiming(turnsOf(turns, scope, crop, use), crop, days, use)]] : [];
  });
}

const cropKeyIn = (scope: AreaScope, crop: CropSnapshot): string =>
  positionCropScopeKey({ ...scope, transplantCropKey: cropSelectionKey(crop) });

// The turns taken by transplants and those the rows are for. A transplant past the last turn is none.
function turnsOf(
  { of, transplants, taken }: CropTurns,
  scope: AreaScope,
  crop: CropSnapshot,
  { rows, positionPlans }: TurnsUse,
): PlannedTurn[] {
  const key = cropKeyIn(scope, crop);
  const planted = transplants.flatMap((activity): PlannedTurn[] => {
    const number = taken.get(activity.id);
    const { id, status, completedTransplantPositions, transplantBatch } = activity;
    if (!number || status === 'cancelled') return [];
    const positions = completedTransplantPositions ?? transplantBatch?.positions ?? [];
    return [{ id, number, of, status, day: transplantDay(activity), plants: positions.length }];
  });
  const drafted = rows.flatMap((row): PlannedTurn[] => {
    const turn = row.proposal?.turn;
    if (!turn || positionCropScopeKey(row) !== key) return [];
    const plants = positionPlans.get(row.id)?.batch.positions.length ?? 0;
    return plants ? [{ ...turn, id: row.id, status: 'draft', day: row.plannedDate, plants }] : [];
  });
  return [...planted, ...drafted].sort((a, b) => a.number - b.number);
}

function withTiming(
  turns: readonly PlannedTurn[],
  crop: CropSnapshot,
  intervalDays: number | null,
  { garden, references, loaded, today }: TurnsUse,
): readonly PlannedTurn[] {
  if (!loaded) return turns;
  const request = { crops: [crop], activity: 'transplant' as const, from: today };
  const timing = recommendActivityTiming({ references, location: garden.location }, request);
  const timings = turnTimings(turns, { today, timing, intervalDays });
  return turns.map((turn) => ({ ...turn, timing: timings.get(turn.id) }));
}
