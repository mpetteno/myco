/*
 * Where the garden workspace stands, and the events that move it. utils/workspaceModel.ts
 * holds the reducer, the starting model and what shows; the types live here so that
 * workspaceTypes.ts can name them without importing the reducer.
 */

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { TimelineAction } from '@/features/actual-state/types/timelineAction';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { Message } from '@/shared/i18n/i18n';
import type { GardenPlace, GardenWorkspacePage, GardenWorkspaceView } from '@/shared/navigation/address';

/** A dialog of the timeline, and where it opened: in the draft picker, Actual state, the full calendar or a phone. */
export type WorkspaceAction = {
  kind: TimelineAction;
  garden: SavedGarden;
  title: string;
  date: string;
  notes?: string;
  manualTitle?: string;
  manualDate?: string;
  activityFocus?: string;
  task?: PlannedTask;
  record?: Extract<GardenInspection, { kind: 'recorded' }>['event'];
  bedId?: string;
  surface?: 'picker' | 'inspection' | 'full' | 'phone';
};

export type PhoneInspection = { bedId?: string; composterId?: string };

export type ActivityReturn = { date: string; view: GardenWorkspaceView; bed?: BedFocus };

/** The page, the view of Actual state and the draft a workspace starts on. */
export type StartingView = Pick<GardenPlace, 'page' | 'view' | 'draftId'>;

/** A plan asked for from the full calendar, waiting for a draft to be chosen. */
export type RequestedPlan = { date: string; title?: string };

export type WorkspaceModel = {
  readonly page: GardenWorkspacePage;
  readonly gardenView: GardenWorkspaceView;
  readonly inspection: GardenInspection;
  readonly inspectionBed: BedFocus | undefined;
  /** The calendar day an activity was opened from, to go back to. */
  readonly activityReturn: ActivityReturn | undefined;
  /** Actual state's calendar is open. */
  readonly inspectionCalendar: boolean;
  /** The draft picker is open. */
  readonly chooserOpen: boolean;
  /** The bed the next draft chosen in the picker opens on. */
  readonly pickerBedId: string | undefined;
  readonly requestedPlan: RequestedPlan | undefined;
  /** The phone shows a bed, the seedbed or a composter instead of the recap. */
  readonly phoneInspection: PhoneInspection | undefined;
  /** The phone bed whose draft is chosen or edited. */
  readonly phoneBedEdit: BedFocus | undefined;
  /** Why the draft chosen for the phone bed did not open, worded where it is shown. */
  readonly bedDraftError: Message | undefined;
  readonly action: WorkspaceAction | undefined;
  readonly draftActionsOpen: boolean;
  /** Asks whether to give up a correction; `run` goes on once it is. */
  readonly discard: { readonly run: () => void } | undefined;
};

type Inspected = { readonly inspection: GardenInspection };

/** What each event carries, by its type. */
export type WorkspacePayloads = {
  /** A read answered: only the inspection changes. */
  inspected: Inspected;
  dayShown: Inspected;
  outcomeRecorded: Inspected;
  activityShown: Inspected & { activity?: string; keepBedId?: string; fromCalendar?: boolean };
  calendarDayReturned: Inspected;
  calendarRecordShown: Inspected;
  /** What a dialog saved, shown in Actual state. */
  resultShown: Inspected;
  viewChanged: { view: GardenWorkspaceView };
  bedFocused: { bed: BedFocus | undefined };
  inspectionCalendarOpened: object;
  inspectionCalendarClosed: object;
  inspectPageShown: { bed?: BedFocus; today: string };
  draftsOpened: { bedId?: string };
  /** The drafts page opened on a bed of the open draft. */
  draftBedEntered: object;
  phoneBedEdited: { bed: BedFocus; inDraft: boolean };
  phoneRecapReturned: object;
  phoneMapOpened: { view: GardenWorkspaceView; bedId?: string; bed?: BedFocus };
  phoneComposterOpened: Inspected & { composterId: string };
  phoneInspectionClosed: object;
  pickerOpened: { bedId?: string };
  /** The open draft was closed elsewhere: the picker opens to choose another. */
  draftClosedElsewhere: object;
  bedMissing: { message: Message };
  /** A draft was chosen in the picker, with the plan asked for earlier opened in it. */
  draftChosen: { plan?: WorkspaceAction };
  draftCopied: object;
  copyStarted: { action: WorkspaceAction; inPicker: boolean };
  correctionStarted: Inspected;
  correctionEditorClosed: object;
  planRequested: { date: string; title?: string };
  requestedPlanCancelled: object;
  /** A new draft was saved, and the plan asked for earlier opens in it. */
  requestedPlanOpened: { action: WorkspaceAction };
  dialogOpened: { action: WorkspaceAction };
  dialogClosed: object;
  fullCalendarClosed: object;
  draftActionsOpened: object;
  draftActionsClosed: object;
  discardAsked: { run: () => void };
  discardAnswered: object;
};

/** A move of the workspace, named for what happened. */
export type WorkspaceEvent<Type extends keyof WorkspacePayloads = keyof WorkspacePayloads> = {
  [Name in Type]: { readonly type: Name } & WorkspacePayloads[Name];
}[Type];

/** What lies outside the model and changes which screen shows. */
export type WorkspaceAround = {
  readonly phone: boolean;
  /** No other screen covers the workspace. */
  readonly active: boolean;
  readonly notes: boolean;
  readonly fullOpen: boolean;
  readonly busy: boolean;
  /** The id of the draft open in the editor. */
  readonly draftId: string | undefined;
  readonly correcting: boolean;
};

export type WorkspaceShown = {
  /** The plan of the open draft fills the workspace. */
  readonly standalonePlanner: boolean;
  readonly phoneVisible: boolean;
  readonly inspectionVisible: boolean;
  readonly draftVisible: boolean;
  /** The drafts show their list, not a draft: the picker is open or no draft is, and no record is corrected. */
  readonly choosingDraft: boolean;
  /** Where a dialog shows inside a screen instead of on its own. */
  readonly inline: WorkspaceAction['surface'];
  readonly editorActive: boolean;
  readonly editorHidden: boolean;
  /** An editor is the screen underneath: Back from the calendar or the catalogue returns to it. */
  readonly editorUnderneath: boolean;
};

/**
 * A move that leaves something: Actual state's or the drafts' page, a phone's draft for the
 * recap, the garden for the gardens list or the calendar, a selection for a new draft or
 * correction, the correction editor, and the browser's Back or Forward to the calendar or to
 * another garden.
 */
export type LeaveMove =
  | 'inspectPage'
  | 'draftsPage'
  | 'phoneRecap'
  | 'gardens'
  | 'calendar'
  | 'newDraft'
  | 'correctionClosed'
  | 'browserCalendar'
  | 'browserGarden';

/**
 * What a leave does first, in order: asks about the changed forms (the shared prompt), closes
 * the open dialog, gives up the correction (asked when it has changes), shows Actual state
 * under the calendar, saves the open draft, and makes the move. Without `move` it stays.
 */
export type LeaveStep = 'forms' | 'dialog' | 'correction' | 'actualState' | 'saveDraft' | 'move';

/** What is open when a move leaves. */
export type LeaveSituation = { readonly dialog: boolean; readonly correction: boolean };
