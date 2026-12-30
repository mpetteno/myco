/*
 * What the plan of a draft shows, worked out in one place from what it holds: the rows with the
 * seedbed changes projected on them, the position plans of the transplants, the list and the
 * calendar the rows make, the sowings and the transplants they supply, and when each activity is due. The steps are chained here, in the
 * order they need each other: the functions tests/architecture/deep-modules.test.mjs names are
 * called nowhere else, and the rest imported below, such as the row helpers of draftActivities, is
 * shared with the hooks and the cards. Nothing is stored.
 */

import { preparesGround } from '@/domain/activities/activityProposals';
import type { ActivityReview, RelatedActivity, ActivityProposal } from '@/domain/activities/activityProposals';
import { rowProposal } from '@/domain/activities/draftActivities';
import type { PlanItem, DraftActivity } from '@/domain/activities/draftActivities';
import type { DraftSource } from '@/domain/activities/drafts';
import { mulchWorkAdvice } from '@/domain/activities/mulchWork';
import type { MulchWorkAdvice } from '@/domain/activities/mulchWork';
import { pairedCut } from '@/domain/activities/newDraftActivities';
import type { PlanInput, PlanLanguage } from '@/domain/activities/newDraftActivities';
import {
  calendarItems,
  groupedPlanItems,
  sowingCardsByItem,
  transplantCardsByItem,
} from '@/domain/activities/planCards';
import type { PlanGroup, SowingCardGroup, TransplantCardGroup } from '@/domain/activities/planCards';
import { rowsReadyToSchedule, transplantPositionPlans } from '@/domain/activities/planPositions';
import type { PositionPlan } from '@/domain/activities/planPositions';
import { listedPlan, reviewInPlace, reviewedWork, sowingDate } from '@/domain/activities/planReview';
import type { ReviewedWork } from '@/domain/activities/planReview';
import { seedbedProjection } from '@/domain/activities/planSeedbed';
import type { SeedbedLinkChange } from '@/domain/activities/planSeedbed';
import { planTimings } from '@/domain/activities/planTiming';
import {
  outdoorPlantings,
  seedbedSowings,
  sowingWindowsOf,
  timedTransplant,
  transplantOptionsIn,
  transplantSupplyPlans,
} from '@/domain/activities/planTransplants';
import type { TransplantPlan } from '@/domain/activities/planTransplants';
import { plannedTurns } from '@/domain/activities/planTurns';
import type { PlannedTurn } from '@/domain/activities/planTurns';
import { preparationAmendmentScope } from '@/domain/activities/preparationAmendments';
import type { AmendmentScope } from '@/domain/activities/preparationAmendments';
import type { PlannedSowing, SowingWindow } from '@/domain/activities/transplantReadiness';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import type { StandingCrop } from '@/domain/calendar/careStanding';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey, seedbedLinksByKey } from '@/domain/seedbed/seedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';

/** What the plan holds and knows, for planView. */
export type PlanViewInput = {
  readonly source: DraftSource;
  readonly review: ActivityReview;
  /** The review's proposals for the draft as it is planned. */
  readonly proposals: readonly ActivityProposal[];
  /** The draft with the seedbed changes of the plan applied. */
  readonly garden: SavedGarden;
  readonly seedbedChanges: ReadonlyMap<string, SeedbedLinkChange>;
  /** The rows being edited. */
  readonly rows: readonly DraftActivity[];
  readonly references: { readonly data: ReferenceTablesWithCrops | null; readonly loaded: boolean };
  /** The seedlings the draft's seedbed offers for transplanting. */
  readonly transplantOptions: readonly SeedbedLine[];
  readonly today: string;
  readonly language: PlanLanguage;
  /** The crops that stand in the recorded garden, for the advice on mulching them; none when not read. */
  readonly standing?: readonly StandingCrop[];
};

/** What the plan of a draft shows. */
export type PlanView = {
  readonly related: readonly RelatedActivity[];
  readonly relatedById: ReadonlyMap<string, RelatedActivity>;
  readonly completed: readonly RelatedActivity[];
  readonly cancelledCuts: ReadonlySet<RelatedActivity>;
  readonly seedbedLinks: ReadonlyMap<string, SeedbedLink>;
  /** The edited rows, with the seedbed changes projected on them, without the cuts their sowings carry. */
  readonly projectedRows: readonly DraftActivity[];
  /** The same rows with the cuts of their sowings. */
  readonly rowsWithCuts: readonly DraftActivity[];
  readonly positionPlans: ReadonlyMap<string, PositionPlan>;
  /** The turns of the crops planted a part at a time, by area and crop (`positionCropScopeKey`). */
  readonly turns: ReadonlyMap<string, readonly PlannedTurn[]>;
  /** The areas each row that feeds the ground prepares. */
  readonly amendmentScopes: ReadonlyMap<string, AmendmentScope>;
  readonly sowingCardForItem: ReadonlyMap<string, SowingCardGroup>;
  readonly cardForItem: ReadonlyMap<string, TransplantCardGroup>;
  /** The cards and single activities of the list. */
  readonly groups: readonly PlanGroup[];
  /** What the draft calendar shows, with the day a draft row is suggested for when it has none. */
  readonly calendar: readonly { readonly item: PlanItem; readonly suggestedDay?: string }[];
  readonly scheduleRows: readonly DraftActivity[];
  readonly transplantOptionsByLink: ReadonlyMap<string, SeedbedLine>;
  readonly manualTransplants: ReadonlySet<string>;
  readonly sowings: readonly PlannedSowing[];
  readonly editableSowings: ReadonlyMap<string, DraftActivity>;
  readonly transplantPlans: ReadonlyMap<string, TransplantPlan>;
  readonly windowsBySowing: ReadonlyMap<string, ReadonlyMap<string, SowingWindow>>;
  readonly scopedTransplantOptions: (scope: ActivityProposal) => readonly SeedbedLine[];
  readonly transplantTimingActivity: (row: DraftActivity) => ActivityProposal;
  readonly sowingDateForCut: (sowingId?: string) => string;
  readonly timingFor: (row: DraftActivity) => ActivityTiming | undefined;
  /** What the catalogue advises for a mulch of the plan, by the crops of its areas; nothing for other work. */
  readonly mulchAdviceFor: (activity: ActivityProposal) => MulchWorkAdvice | undefined;
};

// The rows planView works out first, which the sowings and timings are read from.
type PlannedRows = Pick<PlanView, 'projectedRows' | 'rowsWithCuts' | 'positionPlans'> & { readonly work: ReviewedWork };

/** Works out what the plan of a draft shows from what it holds: see the top of this file. */
export function planView(given: PlanViewInput): PlanView {
  const input = { ...given, review: reviewInPlace(given.review, given.garden) };
  const { source, review, garden, transplantOptions } = input;
  const rows = workedOutRows(input);
  const { work, ...shownRows } = rows;
  const { positionPlans, rowsWithCuts } = rows;
  const supply = plannedSupply(input, rows);
  const { cancelledCuts, planItems } = listedPlan(review, source.version, work, rowsWithCuts);
  const sowingCardForItem = sowingCardsByItem(planItems);
  const cardForItem = transplantCardsByItem(planItems, positionPlans);
  const groups = groupedPlanItems(planItems, { transplants: cardForItem, sowings: sowingCardForItem });
  const calendar = calendarItems(planItems, cardForItem, positionPlans).map((item) => ({
    item,
    suggestedDay:
      item.kind === 'draft' &&
      (!cardForItem.has(item.id) || positionPlans.get(item.id)?.batch.positions.length) &&
      !preparesGround(rowProposal(item.row))
        ? supply.timingFor(item.row)?.suggestedDay
        : undefined,
  }));

  return {
    related: work.planned,
    relatedById: work.relatedById,
    completed: work.completed,
    ...shownRows,
    ...supply,
    cancelledCuts,
    seedbedLinks: seedbedLinksByKey(garden.seedbed?.links),
    amendmentScopes: new Map(
      rowsWithCuts.flatMap((row) => {
        const scope = preparationAmendmentScope(garden, rowProposal(row));
        return scope ? [[row.id, scope] as const] : [];
      }),
    ),
    sowingCardForItem,
    cardForItem,
    groups,
    calendar,
    scheduleRows: rowsReadyToSchedule(rowsWithCuts, positionPlans),
    transplantOptionsByLink: new Map(
      transplantOptions.map((line) => [
        seedbedLinkKey({ ...line.sources[0], cropKey: cropSelectionKey(line.crop) }),
        line,
      ]),
    ),
    scopedTransplantOptions: (scope) => transplantOptionsIn(transplantOptions, scope),
  };
}

// The rows with the seedbed changes projected on them, with the cuts their sowings carry and the
// positions of their transplants.
function workedOutRows(input: PlanViewInput): PlannedRows {
  const { source, review, garden } = input;
  const work = reviewedWork(review, source.version);
  const projectSeedbed = seedbedProjection(garden, input.seedbedChanges);
  const projectedRows = input.rows.map(projectSeedbed);
  const context: PlanInput = { source, review };
  return {
    work,
    projectedRows,
    rowsWithCuts: projectedRows.flatMap((row) => [row, ...pairedCut(row, context, input.language)]),
    positionPlans: transplantPositionPlans(projectedRows, garden, review),
  };
}

// The sowings the rows plan, the transplants they supply, and when each activity is due.
function plannedSupply(input: PlanViewInput, { work, projectedRows, positionPlans }: PlannedRows) {
  const { garden, transplantOptions } = input;
  const reference = { references: input.references.data, loaded: input.references.loaded };
  const done = [...work.planned, ...work.completed];
  const manualTransplants = new Set(
    projectedRows.filter((row) => row.activityType === 'transplant' && !row.proposal).map((row) => row.id),
  );
  const transplantTimingActivity = (row: DraftActivity) =>
    timedTransplant(row, positionPlans.get(row.id)?.batch, manualTransplants.has(row.id), transplantOptions);
  const outdoor = outdoorPlantings(projectedRows, done, transplantTimingActivity);
  const sowings = seedbedSowings(projectedRows, done);
  const transplantPlans = transplantSupplyPlans(outdoor, { options: transplantOptions, sowings, ...reference });
  const windows = sowingWindowsOf(transplantPlans);
  const timed = { ...reference, garden, today: input.today, rows: projectedRows };
  const turns = plannedTurns({ ...timed, review: input.review, positionPlans });
  const sowingDateForCut = (id?: string) => sowingDate(id, work.relatedById, projectedRows);
  const mulch = { garden, rules: input.references.data?.care_rules ?? [], outdoor, standing: input.standing ?? [] };
  return {
    manualTransplants,
    transplantTimingActivity,
    sowings,
    editableSowings: new Map(
      projectedRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => [row.id, row]),
    ),
    transplantPlans,
    windowsBySowing: windows.windowsBySowing,
    sowingDateForCut,
    turns,
    mulchAdviceFor: (activity: ActivityProposal) => mulchWorkAdvice(activity, mulch),
    timingFor: planTimings({
      ...timed,
      mulch,
      outdoor,
      windows,
      turns: turns.values(),
      timedActivity: transplantTimingActivity,
      sowingDate: sowingDateForCut,
    }),
  };
}
