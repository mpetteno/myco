/*
 * What a plan draft is opened with, and the state its hooks share. Each hook behind
 * useDraftPlanController.ts owns one part of it; the types live here so that the hooks
 * can be put together without importing each other.
 */

import type { ReactNode } from 'react';

import type { Activity, ActivityType } from '@/domain/activities/activities';
import type { ActivityReview, ActivityProposal } from '@/domain/activities/activityProposals';
import type { ActivityWork } from '@/domain/activities/activityWork';
import type { DraftActivity, SavedDraftActivity } from '@/domain/activities/draftActivities';
import type { DraftSource, GardenDraft } from '@/domain/activities/drafts';
import type { PlanInput } from '@/domain/activities/newDraftActivities';
import type { PlanView } from '@/domain/activities/planView';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { RecordedWork } from '@/domain/records/records';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';
import type { DraftPlanner, ScheduledTransplantEdit } from '@/features/planning/hooks/plannerContext';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';
import type { PlanEvent, PlanModel } from '@/features/planning/types/planModel';
import type { TypedPlan } from '@/features/planning/utils/keptEdits';
import type { ActualResult } from '@/features/records/api/activityRepository';
import type { SavedDraftActivities } from '@/features/records/api/draftRepository';
import type { Message } from '@/shared/i18n/i18n';

/** What the record dialog of the plan is drawn with: the activity being recorded and what its buttons do. */
export type RecordDialogProps = {
  garden: SavedGarden;
  activity: Activity;
  /** The day the dialog starts on. */
  date: string;
  onClose: () => void;
  /** Records the activity. A failure is thrown for the dialog to show. */
  onSubmit: (details: RecordedWork, result?: ActualResult) => Promise<void>;
};

/** What a plan is opened for: one bed, or a new activity with its title and day. */
export type PlanOpenedFor = {
  readonly bedId?: string;
  readonly manualTitle?: string;
  readonly manualDate?: string;
};

/** What the plan tells the screen it is drawn in. */
export type DraftPlanEvents = {
  readonly close: () => void;
  readonly draftChanged: (draft: GardenDraft) => void;
  readonly unplanned: (id: string) => void;
  /** A completed activity was undone or divided: the recorded garden changed. */
  readonly undone: () => void;
  /** The plan saved activities; with `close` it has nothing more to ask and closes. */
  readonly planSaved: (activities: readonly Activity[], then: { readonly close: boolean }) => void;
};

export type DraftPlanProps = {
  source: DraftSource;
  openedFor: PlanOpenedFor;
  seedbedEvents?: readonly SeedbedEvent[];
  showHeading?: boolean;
  events: DraftPlanEvents;
  /** Closes the draft and leaves its plan; absent until something from it is recorded and nothing is on the calendar. */
  onCloseDraft?: () => void;
  /** Draws the record dialog of Record done: the workspace's, which records the work it shows. */
  recordDialog: (recording: RecordDialogProps) => ReactNode;
  /** Draws what the workspace adds to the day chosen in the plan's calendar, under its activities. */
  renderDay?: (day: string) => ReactNode;
};

/** What a plan draft opens with: the draft's review and the plan's rows saved with it, read together, for `source`. */
export type PlanOpenedWith = {
  /** The draft both were read for: the one the plan opened for, or its newest version at a reload. */
  readonly source: DraftSource;
  readonly review: ActivityReview;
  readonly stored: SavedDraftActivities;
  /** What was typed in the plan before a reload, which it opens with again. */
  readonly typed?: TypedPlan;
};

/** Reads the newest draft with its review and rows, for the plan that shows `source`, and opens it anew with `typed`; rejects with why it could not. */
export type ReloadPlan = (source: DraftSource, typed: TypedPlan) => Promise<void>;

/** A plan draft whose review and rows have loaded. */
export type DraftPlanEditorProps = {
  draft: DraftPlanProps;
  opened: PlanOpenedWith;
  reload: ReloadPlan;
  today: string;
};

/** The props as the plan's hooks read them: what it was opened for and what it tells, one by one. */
export type OpeningProps = Pick<DraftPlanProps, 'source' | 'seedbedEvents' | 'recordDialog'> &
  PlanOpenedFor &
  PlanOpenedWith & {
    readonly reload: ReloadPlan;
    readonly today: string;
    readonly onClose: DraftPlanEvents['close'];
    readonly onDraftChanged: DraftPlanEvents['draftChanged'];
    readonly onUnplanned: DraftPlanEvents['unplanned'];
    readonly onUndone: DraftPlanEvents['undone'];
    readonly onSaved: DraftPlanEvents['planSaved'];
  };

/** A row taken out of the plan. It goes when the draft is saved, and comes back on undo. */
export type StagedRemoval = { row: DraftActivity; positionsOnly?: boolean };
export type ReviewedDraftPlan = { source: DraftSource; review: ActivityReview; proposals: readonly ActivityProposal[] };

/** What the rows are rebuilt from after the draft was saved. It is kept until that succeeds. */
export type PendingRefresh = {
  source: DraftSource;
  keepSowings: boolean;
  removedKeys: ReadonlySet<string>;
  editedRows: readonly DraftActivity[];
  /** Where the first row of one of these types takes the focus once the plan is rebuilt, after a change of how it is done. */
  focus?: Pick<DraftActivity, 'bedId' | 'areaId'> & {
    readonly types: readonly ActivityType[];
    /** Of an area with several crops, the one the row plants. */
    readonly cropKey?: string;
  };
  /** What the plan says once it is rebuilt, of the change that saved the draft. */
  notice?: PlanNotice;
};

/** What the plan says of the activities it last scheduled, recorded, undid or divided, worded where it shows. */
export type PlanNotice = Message & {
  key:
    | 'planning.activityRecorded'
    | 'planning.activitiesRecorded'
    | 'planning.activityScheduled'
    | 'planning.activityUndone'
    | 'planning.activityDivided';
};

/** The activity in the record dialog: a row of the plan, or an activity already on the calendar. */
export type Recording = { row?: DraftActivity; activity: Activity };

/**
 * The props the hooks read. usePlanModel keeps the source and
 * review the plan was opened with under `opened`. Its `savedRows` are the baseline the rows are compared with, which a save, a
 * refresh, an adoption, an unplan and the review read after a record each replace.
 */
export type PlanInputs = Pick<
  OpeningProps,
  | 'today'
  | 'seedbedEvents'
  | 'bedId'
  | 'manualTitle'
  | 'manualDate'
  | 'onClose'
  | 'onDraftChanged'
  | 'onUnplanned'
  | 'onUndone'
  | 'onSaved'
  | 'reload'
>;

/** The plan's model (types/planModel.ts), the event that changes it, and what the hook holding it works out. */
export type PlanModelState = PlanModel & {
  source: DraftSource;
  review: ActivityReview;
  proposals: readonly ActivityProposal[];
  savedSeedbedLinks: ReadonlyMap<string, SeedbedLink>;
  garden: DraftPlanner['garden'];
  seedbedEdited: boolean;
  /** Changes the plan by a named event. */
  edit: (event: PlanEvent) => void;
  workFor: (proposal: ActivityProposal, current?: PlanInput) => ActivityWork;
  newRow: (proposal: ActivityProposal, options: { automatic: boolean }, current?: PlanInput) => DraftActivity;
  /** The position rows the review suggests that `current` does not hold yet. */
  missingPositionRows: (current: readonly DraftActivity[], next: ReviewedDraftPlan) => DraftActivity[];
  /** Saves the rows with the draft. */
  persistPlan: (nextSource: DraftSource, nextRows: readonly DraftActivity[]) => Promise<void>;
  /** Saves `rows` as the draft's whole list, and keeps the list the save sends back. */
  storeRows: (nextSource: DraftSource, rows: readonly SavedDraftActivity[]) => Promise<void>;
};

export type PlanCards = Pick<
  DraftPlanner,
  | 'shownSowingByCard'
  | 'showSowing'
  | 'shownDayByCard'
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
    DraftPlanner,
    'reference' | 'dressings' | 'workItemsFor' | 'hasRemovals' | 'needsDraftSave' | 'disabled' | 'unplanDisabled'
  > & {
    /** The dressings proposed that have nothing to spread: they count neither as work nor for the calendar. */
    unneeded: ReadonlySet<string>;
    /** An activity shown has no date and a day is suggested for it. */
    suggestedDatesOffered: boolean;
    /** The activities still on the day Use suggested dates gave them. */
    suggestedDatesKept: number;
    /** Gives every activity shown without a date the one suggested for it. */
    takeSuggestedDates: () => void;
  };

/** The props, the state and what is derived from it, before the focus is known. */
export type PlanViewed = PlanInputs & PlanModelState & PlanRunner & PlanCards & PlanViewState;

export type PlannerFocus = {
  openPlannerActivity: (id: string) => void;
  /** Gives the focus to an activity, or to the removal review, once the next change has rendered. */
  focusAfterUpdate: (id: string | undefined) => void;
};

/** Everything the hooks of a plan draft share. */
export type DraftPlanState = PlanViewed & PlannerFocus;
