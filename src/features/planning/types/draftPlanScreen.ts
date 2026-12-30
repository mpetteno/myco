/*
 * The parts of a plan draft's screen, one for each component of DraftPlanEditor.tsx:
 * useDraftPlanController.ts builds them from the plan, and each component reads its own.
 * None of them holds a ref, so the screen compiles.
 */

import type { Activity, ActivityType } from '@/domain/activities/activities';
import type { PlanDocuments } from '@/domain/activities/activityOrder';
import type { PlanItem } from '@/domain/activities/draftActivities';
import type { TransplantArea } from '@/domain/activities/transplantPositions';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { Succession } from '@/domain/layout/succession';
import type { PlannerActions, PlannerView } from '@/features/planning/hooks/plannerContext';
import type { DraftSave } from '@/features/planning/hooks/useDraftSave';
import type { ActivityRecording } from '@/features/planning/hooks/useRecording';
import type { RecordTogether } from '@/features/planning/hooks/useRecordTogether';
import type { RowEdits } from '@/features/planning/hooks/useRowEdits';
import type { ScopeEdits } from '@/features/planning/hooks/useScopeEdits';
import type { SaveWork } from '@/features/records/hooks/workSaveScope';
import type { SowingFailure, TypedSowing } from '@/features/seedbed/types/typedSowing';
import type { FormLeave } from '@/shared/navigation/workspaceNavigationContext';

import type { DraftPlanState, RecordDialogProps, PendingRefresh } from './draftPlan';

/** What the plan calendar marks an activity with: its type, or a direct sowing. */
export type DraftCalendarActivity = ActivityType | 'direct_sowing';

const calendarEntryStatuses = ['draft', 'suggested', 'undated', 'scheduled', 'completed', 'cancelled'] as const;

/** Where an activity of the plan calendar stands. */
export type CalendarEntryStatus = (typeof calendarEntryStatuses)[number];

/** An activity as the plan calendar draws it: its day, its beds and areas by name, and where it stands. */
export type DraftCalendarEntry = {
  id: string;
  date?: string;
  title: string;
  /** What it plants or sows, with the cultivar; none for other work. */
  crop?: string;
  /** What a mulch laid a layer at a time lays. */
  material?: string;
  /** The name of the bed whose list it is in: the seedbed or the whole garden for work of no one bed. */
  place: string;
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
  | 'rowsWithCuts'
  | 'projectedRows'
  | 'groups'
  | 'initiallyOpenBed'
  | 'disabled'
  | 'unneeded'
> & {
  /** The draft and the garden it changes, to name the places of the activities. */
  readonly documents: PlanDocuments;
  /** The choice of the activities to record together. */
  readonly together: Pick<RecordTogether, 'choosable' | 'chosen' | 'choose'>;
};

/** What CloseDraft offers under the plan. */
export type CloseDraftPart = {
  /** All the work of the draft is done. */
  readonly ready: boolean;
  /** The plan is busy, or holds changes to save first. */
  readonly disabled?: boolean;
  readonly onClose: (() => void) | undefined;
};

/** What DraftPlanActions offers under the plan. */
export type PlanActionsPart = Pick<
  DraftPlanState,
  'disabled' | 'hasRemovals' | 'needsDraftSave' | 'scheduleRows' | 'seedbedEdited'
> &
  Pick<ScopeEdits, 'addActivity'> &
  Pick<DraftSave, 'savePlan'> &
  Pick<PlannerActions, 'schedule'> & {
    /** The rows differ from the saved ones. */
    readonly edited: boolean;
    readonly unsavedCalendarEdit: boolean;
    readonly closing: CloseDraftPart;
    readonly together: Pick<RecordTogether, 'chosen' | 'choose' | 'open'>;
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

/** The dialog that records the chosen activities together. */
export type RecordTogetherPart = {
  /** The activities, as the plan lists them. */
  readonly items: readonly PlanItem[];
  readonly documents: PlanDocuments;
  readonly today: string;
  readonly onClose: () => void;
  /** Records them as done on `date`. A failure is thrown for the dialog to show. */
  readonly onSubmit: (date: string) => Promise<void>;
};

/** The question before a completed activity is undone. */
export type UndoPart = {
  readonly activity: Activity;
  readonly onClose: () => void;
  /** Undoes it. A failure is thrown for the dialog to show. */
  readonly onConfirm: () => Promise<void>;
};

/** The form of the materials a completed activity spread. */
export type SpreadPart = {
  readonly activity: Activity;
  readonly onClose: () => void;
  /** They were saved: the plan reads its review again. */
  readonly onSaved: () => void;
};

/** The question of how many turns a completed planting was done in. */
export type SplitPlantingPart = {
  readonly activity: Activity;
  /** Its area, as the draft lays it out. */
  readonly target: TransplantArea;
  readonly onClose: () => void;
  /** Divides it. A failure is thrown for the dialog to show. */
  readonly onConfirm: (succession: Succession) => Promise<void>;
};

export type DraftPlanScreen = {
  /** What the cards read: what they show, what they do, and the plan's save for the forms of recorded work in them. */
  readonly planner: { readonly view: PlannerView; readonly actions: PlannerActions; readonly saveWork: SaveWork };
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
  /** What the dialog that records several activities is opened with, while it is open. */
  readonly recordTogether: RecordTogetherPart | undefined;
  /** The completed activity the plan asks whether to undo, while it does. */
  readonly undo: UndoPart | undefined;
  /** The completed activity whose materials the plan corrects, while it does. */
  readonly spread: SpreadPart | undefined;
  /** The completed planting the plan asks to divide into turns, while it does. */
  readonly split: SplitPlantingPart | undefined;
  /** What the leave prompt asks about the plan's form. */
  readonly leave: FormLeave;
};
