/*
 * What a plan draft is opened with, and the state its hooks share. Each hook behind
 * usePlanDraftController.ts owns one part of it; the types live here so that the hooks
 * can be put together without importing each other.
 */

import type { Dispatch, ReactNode, SetStateAction } from 'react';

import type { ActivityReview, Suggestion } from '@/domain/activities/draftActivityPlan';
import type { DraftSource, GardenDraft, PlannedTask } from '@/domain/activities/gardenTimeline';
import type { SowingCardGroup, TransplantCardGroup } from '@/domain/activities/planCards';
import type { PlanItem, PlannerRow } from '@/domain/activities/plannerRows';
import type { SeedbedChange } from '@/domain/activities/plannerSeedbed';
import type { PlanContext } from '@/domain/activities/planRowFactory';
import type { TaskWork } from '@/domain/activities/taskWork';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import type { SeedbedActual, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';
import type { Planner, ScheduledTransplantEdit } from '@/features/planning/hooks/plannerContext';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';

/** What the record dialog of the plan is drawn with: the activity being recorded and what its buttons do. */
export type RecordDialogProps = {
  garden: SavedGarden;
  task: PlannedTask;
  /** The day the dialog starts on. */
  date: string;
  onClose: () => void;
  /** Records the activity. A failure is thrown for the dialog to show. */
  onSubmit: (details: GardenEventDetails, actual?: readonly SeedbedActual[]) => Promise<void>;
};

export type PlanDraftProps = {
  source: DraftSource;
  activityFocus?: string;
  seedbedEvents?: readonly SeedbedEvent[];
  bedId?: string;
  manualTitle?: string;
  manualDate?: string;
  showHeading?: boolean;
  onClose: () => void;
  onDraftChanged: (draft: GardenDraft) => void;
  onUnplanned: (id: string) => void;
  onSaved: (tasks: readonly PlannedTask[], close: boolean) => void;
  /** Draws the record dialog of Record done: the workspace's, which records the work it shows. */
  recordDialog: (recording: RecordDialogProps) => ReactNode;
};

/** A plan draft whose review has loaded. */
export type ReviewScheduleProps = PlanDraftProps & { review: ActivityReview; today: string };

/** A row taken out of the plan. It goes when the draft is saved, and comes back on undo. */
export type Removal = { row: PlannerRow; positionsOnly?: boolean };
export type ReviewContext = { source: DraftSource; review: ActivityReview; proposals: readonly Suggestion[] };

/** What the rows are rebuilt from after the draft was saved. It is kept until that succeeds. */
export type RefreshContext = {
  source: DraftSource;
  keepSowings: boolean;
  removedKeys: ReadonlySet<string>;
  editedRows: readonly PlannerRow[];
  /** The area whose planting row takes the focus once the plan is rebuilt, after a planting-method change. */
  focus?: Pick<PlannerRow, 'bedId' | 'areaId'>;
};

/** What the plan says of the activity it last scheduled or recorded, worded where it shows. */
export type PlanNotice = {
  key: 'timeline.activityRecorded' | 'timeline.activityScheduleSaved';
  activity: string;
};

/** The activity in the record dialog: a row of the plan, or an activity already on the calendar. */
export type Recording = { row?: PlannerRow; task: PlannedTask };

type Setter<Value> = Dispatch<SetStateAction<Value>>;

/**
 * The props the hooks read, with the signed-in person's id. The values the plan was opened with
 * are named `initial…` in usePlanRows.
 */
export type PlanInputs = Pick<
  ReviewScheduleProps,
  | 'today'
  | 'seedbedEvents'
  | 'bedId'
  | 'manualTitle'
  | 'manualDate'
  | 'onClose'
  | 'onDraftChanged'
  | 'onUnplanned'
  | 'onSaved'
> & { initialFocus?: string; userId: string };

export type PlanRows = {
  context: ReviewContext;
  setContext: Setter<ReviewContext>;
  source: DraftSource;
  review: ActivityReview;
  proposals: readonly Suggestion[];
  seedbedChanges: ReadonlyMap<string, SeedbedChange>;
  setSeedbedChanges: Setter<ReadonlyMap<string, SeedbedChange>>;
  savedSeedbedLinks: ReadonlyMap<string, SeedbedLink>;
  garden: Planner['garden'];
  seedbedEdited: boolean;
  /** The activity the plan was opened for: the other rows stay hidden until it is scheduled. */
  activityFocus: string | undefined;
  setActivityFocus: Setter<string | undefined>;
  focusedProposals: readonly Suggestion[];
  /** The rows as last saved, which tell an edited row from a saved one. */
  initialRows: PlannerRow[];
  setInitialRows: Setter<PlannerRow[]>;
  rows: PlannerRow[];
  setRows: Setter<PlannerRow[]>;
  /** The generated rows of the activities hidden by the focus, by activity key. */
  overviewDefaults: ReadonlyMap<string, PlannerRow>;
  setOverviewDefaults: Setter<Map<string, PlannerRow>>;
  workFor: (suggestion: Suggestion, current?: PlanContext) => TaskWork;
  newRow: (suggestion: Suggestion, options: { automatic: boolean }, current?: PlanContext) => PlannerRow;
  /** The position rows the review suggests that `current` does not hold yet. */
  missingPositionRows: (current: readonly PlannerRow[], next: ReviewContext) => PlannerRow[];
  /** Keeps the rows in this browser. With a focus, the rows of the other activities stay as stored. */
  persistPlan: (
    nextSource: DraftSource,
    nextRows: readonly PlannerRow[],
    focus?: string,
    removedKeys?: ReadonlySet<string>,
  ) => void;
};

/** What the last change left to say, besides its failure (usePlanRunner.ts). */
export type PlanStatus = {
  saved: boolean;
  setSaved: Setter<boolean>;
  activityStatus: PlanNotice | undefined;
  setActivityStatus: Setter<PlanNotice | undefined>;
  unplannedTitle: string;
  setUnplannedTitle: Setter<string>;
  invalidRows: ReadonlySet<string>;
  setInvalidRows: Setter<ReadonlySet<string>>;
};

export type PlanProgress = {
  stagedRemovals: readonly Removal[];
  setStagedRemovals: Setter<readonly Removal[]>;
  /** Rows kept in this browser that a removal took away: the stored plan drops them on save. */
  removedLocalBatches: ReadonlySet<string>;
  setRemovedLocalBatches: Setter<ReadonlySet<string>>;
  refreshContext: RefreshContext | undefined;
  setRefreshContext: Setter<RefreshContext | undefined>;
  reviewRefreshNeeded: boolean;
  setReviewRefreshNeeded: Setter<boolean>;
  recording: Recording | undefined;
  setRecording: Setter<Recording | undefined>;
};

export type PlanCards = Pick<
  Planner,
  | 'activeSowings'
  | 'showSowing'
  | 'transplantDays'
  | 'showTransplantDay'
  | 'scheduledEdits'
  | 'changeScheduledBatch'
  | 'clearScheduledEdit'
> & {
  /** Opens the positions of a scheduled transplant for editing, as loaded. */
  openScheduledEdit: (id: string, edit: ScheduledTransplantEdit) => void;
  initiallyOpenBed: string | null | undefined;
  removalReviewId: string;
};

export type PlanRowsView = Pick<
  Planner,
  | 'reference'
  | 'hasRemovals'
  | 'needsDraftSave'
  | 'disabled'
  | 'unplanDisabled'
  | 'related'
  | 'relatedById'
  | 'completed'
  | 'seedbedLinks'
  | 'positionPlans'
  | 'amendmentScopes'
  | 'amendmentCatalogue'
  | 'amendmentHistory'
  | 'visibleIds'
  | 'cancelledCuts'
> & {
  staleFocus: boolean;
  editableRows: PlannerRow[];
  hiddenRows: PlannerRow[];
  baseRows: PlannerRow[];
  visibleRows: PlannerRow[];
  allRows: PlannerRow[];
  planItems: readonly PlanItem[];
  sowingCardForItem: ReadonlyMap<string, SowingCardGroup>;
  cardForItem: ReadonlyMap<string, TransplantCardGroup>;
  scheduleRows: PlannerRow[];
};

export type PlanTransplantView = Pick<
  Planner,
  | 'transplantOptionsByLink'
  | 'scopedTransplantOptions'
  | 'manualTransplants'
  | 'transplantTimingActivity'
  | 'amendmentTransplants'
  | 'sowings'
  | 'editableSowings'
  | 'transplantPlans'
  | 'windowsBySowing'
  | 'sowingDateForCut'
  | 'timingFor'
>;

/** The props, the state and what is derived from it, before the focus is known. */
export type PlanViewed = PlanInputs &
  PlanRows &
  PlanRunner &
  PlanStatus &
  PlanProgress &
  PlanCards &
  PlanRowsView &
  PlanTransplantView;

export type PlannerFocus = {
  openPlannerActivity: (id: string) => void;
  /** Gives the focus to an activity, or to the removal review, once the next change has rendered. */
  focusAfterUpdate: (id: string | undefined) => void;
};

/** Everything the hooks of a plan draft share. */
export type Plan = PlanViewed & PlannerFocus;
