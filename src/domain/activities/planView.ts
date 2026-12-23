/*
 * What the plan of a draft shows, worked out in one place from what it holds: the rows with the
 * seedbed changes projected on them, the rows of the other activities while one is focused, the
 * position plans of the transplants, the list and the calendar the rows make, the sowings and the
 * transplants they supply, and when each activity is due. The steps are chained here, in the
 * order they need each other: the functions tests/architecture/deep-modules.test.mjs names are
 * called nowhere else, and the rest imported below, such as the row helpers of draftActivities, is
 * shared with the hooks and the cards. Nothing is stored.
 */

import { activityKey } from '@/domain/activities/activityProposals';
import type { ActivityReview, RelatedActivity, ActivityProposal } from '@/domain/activities/activityProposals';
import { isPreparationActivity } from '@/domain/activities/activityTitle';
import {
  draftRowKey,
  editableSavedRows,
  manualDraftActivities,
  rowProposal,
  savedRow,
  storedProposal,
} from '@/domain/activities/draftActivities';
import type { PlanItem, DraftActivity, SavedDraftActivity } from '@/domain/activities/draftActivities';
import type { DraftSource } from '@/domain/activities/drafts';
import { pairedCut, withDraftDetails } from '@/domain/activities/newDraftActivities';
import type { PlanInput, PlanLanguage } from '@/domain/activities/newDraftActivities';
import {
  calendarItems,
  groupedPlanItems,
  sowingCardsByItem,
  transplantCardsByItem,
  visibleGroups,
} from '@/domain/activities/planCards';
import type { PlanGroup, SowingCardGroup, TransplantCardGroup } from '@/domain/activities/planCards';
import { rowsReadyToSchedule, transplantPositionPlans } from '@/domain/activities/planPositions';
import type { PositionPlan } from '@/domain/activities/planPositions';
import { listedPlan, reviewedWork, sowingDate } from '@/domain/activities/planReview';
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
import { preparationAmendmentScope } from '@/domain/activities/preparationAmendments';
import type { AmendmentScope } from '@/domain/activities/preparationAmendments';
import type { PlannedSowing, SowingWindow } from '@/domain/activities/transplantReadiness';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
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
  /** The rows taken out of the plan until the draft is saved. */
  readonly removed: readonly DraftActivity[];
  /** The stored rows a removal took away: they stay off their cards until the plan is saved. */
  readonly removedStoredKeys: ReadonlySet<string>;
  /** The activity the plan was opened for: the rows of the others are hidden, but still count. */
  readonly focus?: {
    /** The generated row of each other activity, by activity key. */
    readonly defaults: ReadonlyMap<string, DraftActivity>;
    /** The rows kept for the draft, whose details the hidden rows take. */
    readonly stored: readonly SavedDraftActivity[];
  };
  readonly references: { readonly data: ReferenceTablesWithCrops | null; readonly loaded: boolean };
  /** The seedlings the draft's seedbed offers for transplanting. */
  readonly transplantOptions: readonly SeedbedLine[];
  readonly today: string;
  readonly language: PlanLanguage;
};

/** What the plan of a draft shows. */
export type PlanView = {
  readonly related: readonly RelatedActivity[];
  readonly relatedById: ReadonlyMap<string, RelatedActivity>;
  readonly completed: readonly RelatedActivity[];
  readonly cancelledCuts: ReadonlySet<RelatedActivity>;
  readonly seedbedLinks: ReadonlyMap<string, SeedbedLink>;
  /** The edited rows, with the seedbed changes projected on them. */
  readonly projectedRows: readonly DraftActivity[];
  /** The rows of the activities the focus hides. */
  readonly hiddenRows: readonly DraftActivity[];
  /** Every row, shown or hidden, before the cuts their sowings carry. */
  readonly plannedRows: readonly DraftActivity[];
  /** The rows shown, with the cuts of their sowings. */
  readonly visibleRows: readonly DraftActivity[];
  readonly visibleIds: ReadonlySet<string>;
  readonly plannedRowsWithCuts: readonly DraftActivity[];
  readonly positionPlans: ReadonlyMap<string, PositionPlan>;
  readonly amendmentScopes: ReadonlyMap<string, AmendmentScope>;
  readonly sowingCardForItem: ReadonlyMap<string, SowingCardGroup>;
  readonly cardForItem: ReadonlyMap<string, TransplantCardGroup>;
  /** Every group of the list, shown or not, which the counts read. */
  readonly groups: readonly PlanGroup[];
  /** The groups the list shows. */
  readonly shownGroups: readonly PlanGroup[];
  /** What the draft calendar shows, with the day a draft row is suggested for when it has none. */
  readonly calendar: readonly { readonly item: PlanItem; readonly suggestedDay?: string }[];
  readonly scheduleRows: readonly DraftActivity[];
  readonly transplantOptionsByLink: ReadonlyMap<string, SeedbedLine>;
  readonly manualTransplants: ReadonlySet<string>;
  readonly amendmentTransplants: readonly (RelatedActivity | ActivityProposal)[];
  readonly sowings: readonly PlannedSowing[];
  readonly editableSowings: ReadonlyMap<string, DraftActivity>;
  readonly transplantPlans: ReadonlyMap<string, TransplantPlan>;
  readonly windowsBySowing: ReadonlyMap<string, ReadonlyMap<string, SowingWindow>>;
  readonly scopedTransplantOptions: (scope: ActivityProposal) => readonly SeedbedLine[];
  readonly transplantTimingActivity: (row: DraftActivity) => ActivityProposal;
  readonly sowingDateForCut: (sowingId?: string) => string;
  readonly timingFor: (row: DraftActivity) => ActivityTiming | undefined;
};

// The rows planView works out first, which the sowings and timings are read from.
type PlannedRows = Pick<
  PlanView,
  | 'projectedRows'
  | 'hiddenRows'
  | 'plannedRows'
  | 'visibleRows'
  | 'visibleIds'
  | 'plannedRowsWithCuts'
  | 'positionPlans'
> & { readonly work: ReviewedWork };

/** Works out what the plan of a draft shows from what it holds: see the top of this file. */
export function planView(input: PlanViewInput): PlanView {
  const { source, review, garden, transplantOptions } = input;
  const rows = workedOutRows(input);
  const { work, ...shownRows } = rows;
  const { positionPlans, visibleRows, visibleIds, plannedRowsWithCuts } = rows;
  const supply = plannedSupply(input, rows);
  const { cancelledCuts, planItems } = listedPlan(review, source.version, work, plannedRowsWithCuts);
  const sowingCardForItem = sowingCardsByItem(planItems);
  const cardForItem = transplantCardsByItem(planItems, positionPlans);
  const groups = groupedPlanItems(planItems, { transplants: cardForItem, sowings: sowingCardForItem });
  const calendar = calendarItems(planItems, cardForItem, positionPlans).map((item) => ({
    item,
    suggestedDay:
      item.kind === 'draft' && !cardForItem.has(item.id) && !isPreparationActivity(item.row.activityType)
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
      plannedRowsWithCuts.flatMap((row) => {
        const scope = preparationAmendmentScope(garden, rowProposal(row));
        return scope ? [[row.id, scope] as const] : [];
      }),
    ),
    sowingCardForItem,
    cardForItem,
    groups,
    shownGroups: visibleGroups(groups, visibleIds),
    calendar,
    scheduleRows: rowsReadyToSchedule(visibleRows, positionPlans),
    transplantOptionsByLink: new Map(
      transplantOptions.map((line) => [
        seedbedLinkKey({ ...line.sources[0], cropKey: cropSelectionKey(line.crop) }),
        line,
      ]),
    ),
    scopedTransplantOptions: (scope) => transplantOptionsIn(transplantOptions, scope),
  };
}

// The rows with the seedbed changes projected on them, shown or hidden, with the cuts their
// sowings carry and the positions of their transplants.
function workedOutRows(input: PlanViewInput): PlannedRows {
  const { source, review, garden } = input;
  const work = reviewedWork(review, source.version);
  const projectSeedbed = seedbedProjection(garden, input.seedbedChanges);
  const projectedRows = input.rows.map(projectSeedbed);
  const hiddenRows = hiddenRowsOf(input).map(projectSeedbed);
  const plannedRows = [...projectedRows, ...hiddenRows];
  const context: PlanInput = { source, review };
  const withCut = (row: DraftActivity) => [row, ...pairedCut(row, context, input.language)];
  const visibleRows = projectedRows.flatMap(withCut);
  return {
    work,
    projectedRows,
    hiddenRows,
    plannedRows,
    visibleRows,
    visibleIds: new Set(visibleRows.map((row) => row.id)),
    plannedRowsWithCuts: [...visibleRows, ...hiddenRows.flatMap(withCut)],
    positionPlans: transplantPositionPlans(plannedRows, garden, review),
  };
}

// The sowings the rows plan, the transplants they supply, and when each activity is due.
function plannedSupply(input: PlanViewInput, { work, plannedRows, hiddenRows, positionPlans }: PlannedRows) {
  const { garden, references, transplantOptions } = input;
  const done = [...work.planned, ...work.completed];
  const manualTransplants = new Set(
    plannedRows.filter((row) => row.activityType === 'transplant' && !row.proposal).map((row) => row.id),
  );
  const transplantTimingActivity = (row: DraftActivity) =>
    timedTransplant(row, positionPlans.get(row.id)?.batch, manualTransplants.has(row.id), transplantOptions);
  const outdoor = outdoorPlantings(plannedRows, done, transplantTimingActivity);
  const sowings = seedbedSowings(plannedRows, done);
  const hiddenSowingIds = new Set(
    hiddenRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => row.id),
  );
  const transplantPlans = transplantSupplyPlans(outdoor, {
    options: transplantOptions,
    visibleSowings: sowings.filter((sowing) => !hiddenSowingIds.has(sowing.id)),
    hiddenSowings: sowings.filter((sowing) => hiddenSowingIds.has(sowing.id)),
    references: references.data,
    loaded: references.loaded,
  });
  const windows = sowingWindowsOf(transplantPlans);
  const sowingDateForCut = (id?: string) => sowingDate(id, work.relatedById, plannedRows);
  return {
    manualTransplants,
    transplantTimingActivity,
    amendmentTransplants: outdoor.flatMap(({ activity }) =>
      activity.type === 'transplant' && !('status' in activity && activity.status === 'completed') ? [activity] : [],
    ),
    sowings,
    editableSowings: new Map(
      plannedRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => [row.id, row]),
    ),
    transplantPlans,
    windowsBySowing: windows.windowsBySowing,
    sowingDateForCut,
    timingFor: planTimings({
      garden,
      today: input.today,
      references: references.data,
      loaded: references.loaded,
      rows: plannedRows,
      outdoor,
      windows,
      timedActivity: transplantTimingActivity,
      sowingDate: sowingDateForCut,
    }),
  };
}

// The rows of the activities a focus hides: each proposal not edited takes its generated row with
// the details kept for it, and a day added by hand comes back unless it was edited or removed.
function hiddenRowsOf({ focus, proposals, rows, removed, removedStoredKeys, review, source }: PlanViewInput) {
  if (!focus) return [];
  const editedKeys = new Set([...rows, ...removed].flatMap((row) => (row.proposal ? [activityKey(row.proposal)] : [])));
  const editedIds = new Set([...rows, ...removed].map((row) => row.id));
  const stored = editableSavedRows(focus.stored, review);
  return [
    ...proposals.flatMap((proposal) => {
      const key = activityKey(proposal);
      const row = editedKeys.has(key) ? undefined : focus.defaults.get(key);
      if (!row) return [];
      const previous = storedProposal(stored, proposal);
      const candidate = previous ? withDraftDetails(row, previous) : row;
      return editedIds.has(candidate.id) ? [] : [candidate];
    }),
    // A saved manual day cleared here stays off its card until the plan is saved without it.
    ...manualDraftActivities(stored, source).filter(
      (row) => !editedIds.has(row.id) && !removedStoredKeys.has(draftRowKey(savedRow(row))),
    ),
  ];
}
