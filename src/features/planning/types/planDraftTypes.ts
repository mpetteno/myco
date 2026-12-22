/*
 * What a plan draft is opened with, and the state its hooks share. Each hook behind
 * usePlanDraftController.ts owns one part of it; the types live here so that the hooks
 * can be put together without importing each other.
 */

import type { ReactNode } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { ActivityWork } from '@/domain/activities/activityWork';
import type { ActivityReview, Suggestion } from '@/domain/activities/draftActivityPlan';
import type { DraftSource, GardenDraft } from '@/domain/activities/drafts';
import type { PlannerRow, SavedPlanRow } from '@/domain/activities/plannerRows';
import type { PlanContext } from '@/domain/activities/planRowFactory';
import type { PlanView } from '@/domain/activities/planView';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { RecordDetails } from '@/domain/records/records';
import type { SeedbedActual, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';
import type { Planner, ScheduledTransplantEdit } from '@/features/planning/hooks/plannerContext';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';
import type { PlanEvent, PlanModel } from '@/features/planning/types/planModel';
import type { DraftActivities } from '@/features/records/api/draftRepository';

/** What the record dialog of the plan is drawn with: the activity being recorded and what its buttons do. */
export type RecordDialogProps = {
  garden: SavedGarden;
  activity: Activity;
  /** The day the dialog starts on. */
  date: string;
  onClose: () => void;
  /** Records the activity. A failure is thrown for the dialog to show. */
  onSubmit: (details: RecordDetails, actual?: readonly SeedbedActual[]) => Promise<void>;
};

/** What a plan is opened for: one activity, one bed, or a new activity with its title and day. */
export type PlanOpenedFor = {
  readonly activityFocus?: string;
  readonly bedId?: string;
  readonly manualTitle?: string;
  readonly manualDate?: string;
};

/** What the plan tells the screen it is drawn in. */
export type PlanDraftEvents = {
  readonly close: () => void;
  readonly draftChanged: (draft: GardenDraft) => void;
  readonly unplanned: (id: string) => void;
  readonly planSaved: (activities: readonly Activity[], close: boolean) => void;
};

export type PlanDraftProps = {
  source: DraftSource;
  openedFor: PlanOpenedFor;
  seedbedEvents?: readonly SeedbedEvent[];
  showHeading?: boolean;
  events: PlanDraftEvents;
  /** Draws the record dialog of Record done: the workspace's, which records the work it shows. */
  recordDialog: (recording: RecordDialogProps) => ReactNode;
};

/** What a plan draft opens with: the draft's review and the plan's rows saved with it, read together, for `source`. */
export type PlanOpenedWith = {
  /** The draft both were read for: the one the plan opened for, or the one it showed at a reload. */
  readonly source: DraftSource;
  readonly review: ActivityReview;
  readonly stored: DraftActivities;
  /** Reads both again for `source`, the draft the plan shows now, and opens the plan anew, for rows another tab or member saved since. */
  readonly reload: (source: DraftSource) => void;
};

/** A plan draft whose review and rows have loaded. */
export type ReviewScheduleProps = { draft: PlanDraftProps; opened: PlanOpenedWith; today: string };

/** The props as the plan's hooks read them: what it was opened for and what it tells, one by one. */
export type PlanGiven = Pick<PlanDraftProps, 'source' | 'seedbedEvents' | 'recordDialog'> &
  Omit<PlanOpenedFor, 'activityFocus'> &
  PlanOpenedWith & {
    readonly today: string;
    readonly onClose: PlanDraftEvents['close'];
    readonly onDraftChanged: PlanDraftEvents['draftChanged'];
    readonly onUnplanned: PlanDraftEvents['unplanned'];
    readonly onSaved: PlanDraftEvents['planSaved'];
  };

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
export type Recording = { row?: PlannerRow; activity: Activity };

/**
 * The props the hooks read, with the signed-in person's id. usePlanModel keeps the source and
 * review the plan was opened with under `opened`, and the activity it was opened for as
 * `initialFocus`. Its `initialRows` are the baseline the rows are compared with, which a save, a
 * refresh, an adoption, an unplan and the review read after a record each replace.
 */
export type PlanInputs = Pick<
  PlanGiven,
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

/** The plan's model (types/planModel.ts), the event that changes it, and what the hook holding it works out. */
export type PlanModelState = PlanModel & {
  source: DraftSource;
  review: ActivityReview;
  proposals: readonly Suggestion[];
  savedSeedbedLinks: ReadonlyMap<string, SeedbedLink>;
  garden: Planner['garden'];
  seedbedEdited: boolean;
  focusedProposals: readonly Suggestion[];
  /** Changes the plan by a named event. */
  edit: (event: PlanEvent) => void;
  workFor: (suggestion: Suggestion, current?: PlanContext) => ActivityWork;
  newRow: (suggestion: Suggestion, options: { automatic: boolean }, current?: PlanContext) => PlannerRow;
  /** The position rows the review suggests that `current` does not hold yet. */
  missingPositionRows: (current: readonly PlannerRow[], next: ReviewContext) => PlannerRow[];
  /** Saves the rows with the draft. With a focus, the rows of the other activities stay as saved. */
  persistPlan: (
    nextSource: DraftSource,
    nextRows: readonly PlannerRow[],
    focus?: string,
    removedKeys?: ReadonlySet<string>,
  ) => Promise<void>;
  /** Saves `rows` as the draft's whole list, and keeps the list the save sends back. */
  storeRows: (nextSource: DraftSource, rows: readonly SavedPlanRow[]) => Promise<void>;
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

/** What the plan shows, worked out on every render by usePlanView: the view of planView and where the planner stands. */
export type PlanViewState = PlanView &
  Pick<
    Planner,
    | 'reference'
    | 'amendmentCatalogue'
    | 'amendmentHistory'
    | 'hasRemovals'
    | 'needsDraftSave'
    | 'disabled'
    | 'unplanDisabled'
  > & {
    /** The plan was opened for an activity the review no longer proposes. */
    staleFocus: boolean;
  };

/** The props, the state and what is derived from it, before the focus is known. */
export type PlanViewed = PlanInputs & PlanModelState & PlanRunner & PlanCards & PlanViewState;

export type PlannerFocus = {
  openPlannerActivity: (id: string) => void;
  /** Gives the focus to an activity, or to the removal review, once the next change has rendered. */
  focusAfterUpdate: (id: string | undefined) => void;
};

/** Everything the hooks of a plan draft share. */
export type Plan = PlanViewed & PlannerFocus;
