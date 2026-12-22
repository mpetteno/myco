/*
 * What the cards of the plan draft share, in two values: what they show (`PlannerView`: the
 * rows, what the review and the seedbed say about them, where the planner stands) and what they
 * do (`PlannerActions`). usePlanDraftController.ts builds both on every render; a card reads
 * them with `usePlannerView` and `usePlannerActions`, so nothing here is memoized or kept
 * between renders.
 */

import { createContext, useContext } from 'react';

import type { ActivityReview, RelatedActivity, Suggestion } from '@/domain/activities/draftActivityPlan';
import type { DraftSource, PlannedTask } from '@/domain/activities/gardenTimeline';
import type { GreenManureCutInput } from '@/domain/activities/greenManurePlan';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import type { PositionPlan } from '@/domain/activities/planPositions';
import type { TransplantPlan } from '@/domain/activities/planTransplants';
import type { AmendmentScope } from '@/domain/activities/preparationAmendments';
import type { TaskWork } from '@/domain/activities/taskWork';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import type { PlannedSowing, SowingWindow } from '@/domain/activities/transplantReadiness';
import type { ActivityType } from '@/domain/activities/workModel';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { AreaScope } from '@/domain/layout/areaPlan';
import type { SeedbedEvent, SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';
import type { ProductCatalogueState } from '@/features/catalogue/products/hooks/useGroundCatalogue';
import type { PlanningReferences } from '@/features/planning/hooks/usePlanningReferences';
import type { TransplantDay } from '@/features/planning/types/transplantDays';

import type { AmendmentHistoryState } from './useAmendmentHistory';

/** A transplant already on the calendar whose positions are being changed, before it is saved. */
export type ScheduledTransplantEdit = { task: PlannedTask; batch: TransplantBatch };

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
  amendmentCatalogue: ProductCatalogueState;
  amendmentHistory: AmendmentHistoryState;

  // Where the planner stands.
  /** Nothing can be changed: a request is running or the plan has to be refreshed first. */
  disabled: boolean;
  pending: boolean;
  hasRemovals: boolean;
  /** Whether no activity may be unplanned now, from any card: while disabled or a removal waits. */
  unplanDisabled: boolean;
  /** Removals or seedbed changes wait to be saved; until then nothing goes on the calendar. */
  needsDraftSave: boolean;

  // The rows.
  baseRows: readonly PlannerRow[];
  visibleIds: ReadonlySet<string>;
  /** The row the last attempt to schedule or record stopped at. */
  invalidRows: ReadonlySet<string>;
  related: readonly RelatedActivity[];
  relatedById: ReadonlyMap<string, RelatedActivity>;
  completed: readonly RelatedActivity[];
  cancelledCuts: ReadonlySet<RelatedActivity>;
  amendmentScopes: ReadonlyMap<string, AmendmentScope>;
  amendmentTransplants: readonly (RelatedActivity | Suggestion)[];
  timingFor: (row: PlannerRow) => ActivityTiming | undefined;
  workFor: (suggestion: Suggestion) => TaskWork;
  newRow: (suggestion: Suggestion, options: { automatic: boolean }) => PlannerRow;
  sowingDateForCut: (sowingId?: string) => string;

  // Sowings and the transplants they supply.
  sowings: readonly PlannedSowing[];
  editableSowings: ReadonlyMap<string, PlannerRow>;
  seedbedLinks: ReadonlyMap<string, SeedbedLink>;
  transplantOptionsByLink: ReadonlyMap<string, SeedbedPlanLine>;
  positionPlans: ReadonlyMap<string, PositionPlan>;
  transplantPlans: ReadonlyMap<string, TransplantPlan>;
  manualTransplants: ReadonlySet<string>;
  windowsBySowing: ReadonlyMap<string, ReadonlyMap<string, SowingWindow>>;
  scopedTransplantOptions: (scope: Suggestion) => readonly SeedbedPlanLine[];
  transplantTimingActivity: (row: PlannerRow) => Suggestion;
  newDatedSowing: (line: SeedbedPlanLine, date?: string) => PlannerRow;

  // What the cards remember between renders.
  /** The sowing shown in each sowing card, by card id. */
  activeSowings: Readonly<Record<string, string>>;
  /** The day shown in each transplant card, by card id. */
  transplantDays: Readonly<Record<string, string>>;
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
  changeRow: (id: string, change: Partial<PlannerRow>) => void;
  /** Adds a row as it is given. */
  addRow: (row: PlannerRow) => void;
  /** Takes a transplant day out of the plan: a suggested row loses its date and positions, any other row goes. */
  clearTransplantDay: (row: PlannerRow) => void;
  changeScope: (row: PlannerRow, type: ActivityType, bedId: string, areaId?: string) => void;
  chooseEstablishment: (scope: Suggestion, method: 'direct' | 'transplant') => void;
  chooseManualTransplant: (row: PlannerRow, scope: AreaScope | Suggestion, line?: SeedbedPlanLine) => void;
  stageRemoval: (row: PlannerRow, options?: { positionsOnly?: boolean }) => void;
  planCutAgain: (row: RelatedActivity, cut: GreenManureCutInput & { readonly sowingId: string }) => void;
  /** Shows the activity, adding its row when it was hidden, and fills in `date` when the row has none. */
  revealActivity: (id: string, date?: string) => void;
  showNewSowing: (row: PlannerRow) => void;
  linkSowing: (entry: TransplantDay, sowingId?: string, newSowing?: PlannerRow) => Promise<void>;

  // The calendar.
  schedule: (rows: readonly PlannerRow[], options?: { close?: boolean }) => Promise<void>;
  recordRow: (row: PlannerRow) => void;
  recordScheduled: (scheduled: RelatedActivity) => Promise<void>;
  unplan: (scheduled: RelatedActivity) => Promise<void>;
  beginScheduledEdit: (id: string) => Promise<void>;
  saveScheduledEdit: (id: string) => Promise<void>;
};

export type Planner = PlannerView & PlannerActions;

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
