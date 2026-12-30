/*
 * What the cards of the plan draft share, in two values: what they show (`PlannerView`: the
 * rows, what the review and the seedbed say about them, where the planner stands) and what they
 * do (`PlannerActions`). useDraftPlanController.ts builds both on every render; a card reads
 * them with `usePlannerView` and `usePlannerActions`, so nothing here is memoized or kept
 * between renders.
 */

import { createContext, useContext } from 'react';

import type { ActivityType, Activity } from '@/domain/activities/activities';
import type { ActivityReview, RelatedActivity, ActivityProposal } from '@/domain/activities/activityProposals';
import type { ActivityWork, WorkItem } from '@/domain/activities/activityWork';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { DraftSource } from '@/domain/activities/drafts';
import type { GreenManureCutInput } from '@/domain/activities/greenManurePlan';
import type { MulchStaging } from '@/domain/activities/mulchLayers';
import type { MulchWorkAdvice } from '@/domain/activities/mulchWork';
import type { PositionPlan } from '@/domain/activities/planPositions';
import type { TransplantPlan } from '@/domain/activities/planTransplants';
import type { PlannedTurn } from '@/domain/activities/planTurns';
import type { AmendmentScope } from '@/domain/activities/preparationAmendments';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import type { PlannedSowing, SowingWindow } from '@/domain/activities/transplantReadiness';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { AreaScope } from '@/domain/layout/areaPlan';
import type { CropMethod } from '@/domain/seedbed/cropMethods';
import type { SeedbedEvent, SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';
import type { PlanningReferences } from '@/features/planning/hooks/usePlanningReferences';
import type { TransplantDay } from '@/features/planning/types/transplantDays';

import type { Dressings } from './useDressings';

/** A transplant already on the calendar whose positions are being changed, before it is saved. */
export type ScheduledTransplantEdit = { activity: Activity; batch: TransplantBatch };

/** What the cards show. */
export type PlannerView = {
  // What is being planned, and what is known around it.
  source: DraftSource;
  review: ActivityReview;
  /** The draft with the seedbed changes made in the planner applied, saved or not. */
  garden: SavedGarden;
  today: string;
  seedbedEvents: readonly SeedbedEvent[] | undefined;
  reference: PlanningReferences;
  /** The base dressing of the rows that feed the ground. */
  dressings: Dressings;
  /** The dressings proposed that have nothing to spread. */
  unneeded: ReadonlySet<string>;

  // Where the planner stands.
  /** Nothing can be changed: a request is running or the plan has to be refreshed first. */
  disabled: boolean;
  busy: boolean;
  hasRemovals: boolean;
  /** Whether no activity may be unplanned now, from any card: while disabled or a removal waits. */
  unplanDisabled: boolean;
  /** Removals or seedbed changes wait to be saved; until then nothing goes on the calendar. */
  needsDraftSave: boolean;

  // The rows.
  projectedRows: readonly DraftActivity[];
  /** The row the last attempt to schedule or record stopped at. */
  invalidRows: ReadonlySet<string>;
  related: readonly RelatedActivity[];
  relatedById: ReadonlyMap<string, RelatedActivity>;
  completed: readonly RelatedActivity[];
  cancelledCuts: ReadonlySet<RelatedActivity>;
  amendmentScopes: ReadonlyMap<string, AmendmentScope>;
  timingFor: (row: DraftActivity) => ActivityTiming | undefined;
  /** What the catalogue advises for a mulch of the plan, by the crops of its areas; nothing for other work. */
  mulchAdviceFor: (activity: ActivityProposal) => MulchWorkAdvice | undefined;
  workFor: (proposal: ActivityProposal) => ActivityWork;
  /** The instructions of a row, with what the catalogue adds to those it keeps. */
  workItemsFor: (row: DraftActivity) => readonly WorkItem[];
  newRow: (proposal: ActivityProposal, options: { automatic: boolean }) => DraftActivity;
  sowingDateForCut: (sowingId?: string) => string;

  // Sowings and the transplants they supply.
  sowings: readonly PlannedSowing[];
  editableSowings: ReadonlyMap<string, DraftActivity>;
  seedbedLinks: ReadonlyMap<string, SeedbedLink>;
  transplantOptionsByLink: ReadonlyMap<string, SeedbedLine>;
  positionPlans: ReadonlyMap<string, PositionPlan>;
  /** The turns of the crops planted a part at a time, by area and crop (`positionCropScopeKey`). */
  turns: ReadonlyMap<string, readonly PlannedTurn[]>;
  transplantPlans: ReadonlyMap<string, TransplantPlan>;
  manualTransplants: ReadonlySet<string>;
  windowsBySowing: ReadonlyMap<string, ReadonlyMap<string, SowingWindow>>;
  scopedTransplantOptions: (scope: ActivityProposal) => readonly SeedbedLine[];
  transplantTimingActivity: (row: DraftActivity) => ActivityProposal;
  newDatedSowing: (line: SeedbedLine, date?: string) => DraftActivity;

  // What the cards remember between renders.
  /** The sowing shown in each sowing card, by card id. */
  shownSowingByCard: Readonly<Record<string, string>>;
  /** The day shown in each transplant card, by card id. */
  shownDayByCard: Readonly<Record<string, string>>;
  scheduledEdits: Readonly<Record<string, ScheduledTransplantEdit>>;
};

/** What the cards do. */
export type PlannerActions = {
  // What the cards remember between renders.
  showSowing: (card: string, sowing: string) => void;
  showTransplantDay: (card: string, day: string) => void;
  /** Changes the positions of a scheduled transplant being edited, before they are saved. */
  changeScheduledBatch: (id: string, batch: TransplantBatch) => void;
  clearScheduledEdit: (id: string) => void;

  // Changes to the rows.
  /** Shows why the plan cannot go on, as the failure of a request shows. */
  fail: (problem: unknown) => void;
  changeRow: (id: string, change: Partial<DraftActivity>) => void;
  /** Adds a row as it is given. */
  addRow: (row: DraftActivity) => void;
  /** Takes a transplant day out of the plan: a suggested row loses its date and positions, any other row goes. */
  clearTransplantDay: (row: DraftActivity) => void;
  changeScope: (row: DraftActivity, type: ActivityType, bedId: string, areaId?: string) => void;
  chooseEstablishment: (scope: ActivityProposal, method: CropMethod) => void;
  /** Lays a mulch of several layers a layer at a time, or all at once again. */
  stageMulch: (mulch: ActivityProposal, staging: MulchStaging) => void;
  chooseManualTransplant: (row: DraftActivity, scope: AreaScope | ActivityProposal, line?: SeedbedLine) => void;
  stageRemoval: (row: DraftActivity, options?: { positionsOnly?: boolean }) => void;
  planCutAgain: (row: RelatedActivity, cut: GreenManureCutInput & { readonly sowingId: string }) => void;
  /** Turns the card of the activity to it, and gives it the focus. */
  openActivity: (id: string) => void;
  showNewSowing: (row: DraftActivity) => void;
  linkSowing: (entry: TransplantDay, sowingId?: string, newSowing?: DraftActivity) => Promise<void>;

  // The calendar.
  schedule: (rows: readonly DraftActivity[], options?: { close?: boolean }) => Promise<void>;
  openRecordDialog: (row: DraftActivity) => void;
  openRecordDialogForActivity: (scheduled: RelatedActivity) => Promise<void>;
  unplan: (scheduled: RelatedActivity) => Promise<void>;
  /** Asks whether to undo a completed activity. */
  askUndo: (completed: RelatedActivity) => Promise<void>;
  /** Opens the materials spread by a completed activity, to correct them. */
  correctSpread: (completed: RelatedActivity) => Promise<void>;
  /** Asks in how many turns to divide a completed planting. */
  askSplit: (completed: RelatedActivity) => Promise<void>;
  beginScheduledEdit: (id: string) => Promise<void>;
  saveScheduledEdit: (id: string) => Promise<void>;
  /** Moves a scheduled transplant to another day, with its plants. Resolves to whether it moved. */
  moveTransplant: (id: string, day: string) => Promise<boolean>;
};

export type DraftPlanner = PlannerView & PlannerActions;

export const PlannerViewContext = createContext<PlannerView | null>(null);

export const PlannerActionsContext = createContext<PlannerActions | null>(null);

/** What the plan draft a card belongs to shows. A card is only ever rendered inside one, so a missing planner is a bug. */
export function usePlannerView(): PlannerView {
  const view = useContext(PlannerViewContext);
  if (!view) throw new Error('usePlannerView: no plan draft above this component');
  return view;
}

/** What the plan draft a card belongs to does. */
export function usePlannerActions(): PlannerActions {
  const actions = useContext(PlannerActionsContext);
  if (!actions) throw new Error('usePlannerActions: no plan draft above this component');
  return actions;
}
