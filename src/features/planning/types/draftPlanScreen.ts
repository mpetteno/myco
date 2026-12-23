/*
 * The parts of a plan draft's screen, one for each component of DraftPlanEditor.tsx:
 * useDraftPlanController.ts builds them from the plan, and each component reads its own.
 * None of them holds a ref, so the screen compiles.
 */

import type { ActivityType } from '@/domain/activities/activities';
import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { PlannerActions, PlannerView } from '@/features/planning/hooks/plannerContext';
import type { DraftSave } from '@/features/planning/hooks/useDraftSave';
import type { ActivityRecording } from '@/features/planning/hooks/useRecording';
import type { RowEdits } from '@/features/planning/hooks/useRowEdits';
import type { ScopeEdits } from '@/features/planning/hooks/useScopeEdits';
import type { SowingFailure, TypedSowing } from '@/features/seedbed/types/typedSowing';
import type { FormLeave } from '@/shared/navigation/workspaceNavigationContext';

import type { DraftPlanState, RecordDialogProps, PendingRefresh } from './draftPlan';

/** What the plan calendar marks an activity with: its type, or a direct sowing. */
export type DraftCalendarActivity = ActivityType | 'direct_sowing';

/** Where an activity of the plan calendar stands. */
export type CalendarEntryStatus = 'draft' | 'suggested' | 'undated' | 'scheduled' | 'completed' | 'cancelled';

/** An activity as the plan calendar draws it: its day, its beds and areas by name, and where it stands. */
export type DraftCalendarEntry = {
  id: string;
  date?: string;
  title: string;
  scopes: readonly string[];
  beds: readonly string[];
  activity: DraftCalendarActivity;
  status: CalendarEntryStatus;
  activityId?: string;
};

/** What DraftPlanStatus shows: removals to save, the outcome of the last change, a refresh to retry. */
export type PlanStatusPart = Pick<
  DraftPlanState,
  'stagedRemovals' | 'hasRemovals' | 'pendingRefresh' | 'reviewRefreshNeeded' | 'busy' | 'saved' | 'unplannedTitle'
> &
  Pick<DraftPlanState, 'removalReviewId' | 'run' | 'clearFailure'> &
  Pick<RowEdits, 'undoRemoval'> &
  Pick<DraftSave, 'savePlan'> &
  Pick<ActivityRecording, 'refreshAfterRecording'> & {
    readonly error: string;
    /** Reads the plan again, keeping what was typed; shown when someone changed the plan or its garden since it opened. */
    readonly reload: (() => void) | undefined;
    readonly activityNotice: string;
    readonly refreshSavedPlan: (next: PendingRefresh) => Promise<boolean>;
  };

/** What SuggestedDates offers above the activities, and the dates it added. */
export type PlanDatesPart = Pick<
  DraftPlanState,
  'suggestedDatesOffered' | 'suggestedDatesKept' | 'takeSuggestedDates' | 'disabled'
> & { readonly undo: () => void };

/** What PlanActivityList shows: the cards by bed, and what to say when there are none. */
export type PlanListPart = Pick<
  DraftPlanState,
  | 'positionPlans'
  | 'reference'
  | 'visibleRows'
  | 'staleFocus'
  | 'projectedRows'
  | 'groups'
  | 'shownGroups'
  | 'initiallyOpenBed'
> & {
  /** The draft and the garden it changes, to name the places of the activities. */
  readonly documents: { readonly garden: GardenDocument; readonly base: GardenDocument };
};

/** What DraftPlanActions offers under the plan. */
export type PlanActionsPart = Pick<
  DraftPlanState,
  'disabled' | 'hasRemovals' | 'needsDraftSave' | 'activityFocus' | 'scheduleRows' | 'seedbedEdited'
> &
  Pick<ScopeEdits, 'addActivity'> &
  Pick<DraftSave, 'savePlan'> &
  Pick<PlannerActions, 'schedule'> & {
    /** The rows differ from the saved ones. */
    readonly edited: boolean;
    readonly unsavedCalendarEdit: boolean;
  };

/** The draft calendar: the plan's activities by day, and the activity a day's entry opens. */
export type PlanCalendarPart = {
  readonly today: string;
  readonly entries: readonly DraftCalendarEntry[];
  readonly open: (id: string) => void;
};

/** The seedbed planning under the plan, which saves the draft's manual sowings. */
export type PlanSeedbedPart = {
  readonly garden: SavedGarden;
  readonly disabled: boolean;
  readonly save: DraftSave['saveSeedbed'];
  /** Why the plan's last change failed, for the dialog of the sowing that caused it. */
  readonly failure: SowingFailure;
  /** The sowing whose dialog reloaded the plan, as typed there. */
  readonly typed: TypedSowing | undefined;
};

export type DraftPlanScreen = {
  /** What the cards read: what they show, and what they do. */
  readonly planner: { readonly view: PlannerView; readonly actions: PlannerActions };
  readonly showHeading: boolean;
  readonly status: PlanStatusPart;
  readonly dates: PlanDatesPart;
  readonly list: PlanListPart;
  readonly actions: PlanActionsPart;
  readonly calendar: PlanCalendarPart;
  readonly seedbed: PlanSeedbedPart;
  /** The failure shown under the list, when no removal or refresh shows it above. */
  readonly listError: string;
  /** What the record dialog of Record done is opened with, while an activity is being recorded. */
  readonly record: RecordDialogProps | undefined;
  /** What the leave prompt asks about the plan's form. */
  readonly leave: FormLeave;
};
