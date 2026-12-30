/*
 * Where the garden workspace stands (the page, what Actual state shows, the open draft, the
 * correction, the notes, the dialogs), and the events that move it. utils/workspaceModel.ts
 * holds the reducer, the starting model and what shows; the types live here so that
 * workspaceTypes.ts can name them without importing the reducer.
 */

import type { Activity } from '@/domain/activities/activities';
import type { GardenDraft } from '@/domain/activities/drafts';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/notes';
import type { ChangeAction } from '@/features/actual-state/types/gardenChange';
import type { BedFocus, GardenCorrection, ShownState } from '@/features/actual-state/utils/shownState';
import type { Message } from '@/shared/i18n/i18n';
import type { GardenPlace, WorkspacePage, GardenWorkspaceView } from '@/shared/navigation/address';

const workSurfaces = ['draftList', 'actualState', 'fullCalendar', 'phone'] as const;

/** A change asked for in a dialog, and where it opened: in the list of drafts, Actual state, the full calendar or a phone. */
export type WorkspaceAction = {
  kind: ChangeAction;
  garden: SavedGarden;
  /** The title as it is saved, which the dialog shows with `areaNumbers` where it holds their mark. */
  title: string;
  areaNumbers?: string;
  date: string;
  notes?: string;
  manualTitle?: string;
  manualDate?: string;
  activity?: Activity;
  record?: Extract<ShownState, { kind: 'recorded' }>['record'];
  bedId?: string;
  surface?: (typeof workSurfaces)[number];
  /** Shows work added without a draft, once it is saved. */
  onAdded?: (entry: CalendarEntry) => void;
};

export type PhoneFocus = { bedId?: string; composterId?: string };

export type ActivityReturn = { date: string; view: GardenWorkspaceView; bed?: BedFocus };

/** The page, the view of Actual state and the draft a workspace starts on. */
export type StartingView = Pick<GardenPlace, 'page' | 'view' | 'draftId'>;

/** A plan asked for from the full calendar, waiting for a draft to be chosen. */
export type RequestedPlan = { date: string; title?: string };

/** The open draft as the editor opened it (a rename shows its new title), and as it was last saved. */
export type OpenDraft = { readonly opened: GardenDraft; readonly saved: GardenDraft };

const unopenedDrafts = ['closed', 'gone'] as const;

/** Why the draft an address named did not open: it is closed, or it is gone. */
export type UnopenedDraft = (typeof unopenedDrafts)[number];

/** Where the notes open: on a place's notes or on the form of a new one, and what Back says. */
export type NotesLocation = {
  target?: NoteTarget;
  defaultTarget?: NoteTarget;
  startInForm?: boolean;
  backLabel?: string;
};

export type WorkspaceModel = {
  readonly page: WorkspacePage;
  readonly gardenView: GardenWorkspaceView;
  readonly shownState: ShownState;
  readonly focusedBed: BedFocus | undefined;
  /** The calendar day an activity was opened from, to go back to. */
  readonly activityReturn: ActivityReturn | undefined;
  /** Actual state's calendar is open. */
  readonly actualStateCalendar: boolean;
  /** The list of drafts is open. */
  readonly draftListOpen: boolean;
  /** The bed the next draft chosen in the list of drafts opens on. */
  readonly bedIdForNextDraft: string | undefined;
  readonly requestedPlan: RequestedPlan | undefined;
  /** The phone shows a bed, the seedbed or a composter instead of the recap. */
  readonly phoneFocus: PhoneFocus | undefined;
  /** The phone bed whose draft is chosen or edited. */
  readonly phoneBedEdit: BedFocus | undefined;
  /** Why the draft chosen for the phone bed did not open, worded where it is shown. */
  readonly bedDraftError: Message | undefined;
  readonly action: WorkspaceAction | undefined;
  readonly draftActionsOpen: boolean;
  /** Asks whether to give up a correction; `run` goes on once it is. */
  readonly discard: { readonly run: () => void } | undefined;
  /** The draft open in the editor. */
  readonly openDraft: OpenDraft | undefined;
  /** The bed the editor of the open draft opens on: a new value each time, so the same bed opens again. */
  readonly bedToOpen: { readonly id: string } | undefined;
  /** Counts the drafts opened: the editor starts again on each. */
  readonly editorRevision: number;
  /** The recorded layout being corrected, under a key of its own, so its editor starts afresh. */
  readonly correction: GardenCorrection | undefined;
  /** The correction differs from its record: leaving it asks first. */
  readonly correctionDirty: boolean;
  /** The notes panel is open, on this place. */
  readonly notes: NotesLocation | undefined;
};

type WithShownState = { readonly shownState: ShownState };

/** What each event carries, by its type. */
export type WorkspacePayloads = {
  /** A read answered: only the state shown changes. */
  stateShown: WithShownState;
  dayShown: WithShownState;
  outcomeRecorded: WithShownState;
  activityShown: WithShownState & { activity?: string; keepBedId?: string; fromCalendar?: boolean };
  calendarDayReturned: WithShownState;
  /** What a dialog saved, shown in Actual state. */
  resultShown: WithShownState;
  viewChanged: { view: GardenWorkspaceView };
  bedFocused: { bed: BedFocus | undefined };
  actualStateCalendarOpened: object;
  actualStateCalendarClosed: object;
  actualStatePageShown: { bed?: BedFocus; today: string };
  draftsOpened: { bedId?: string };
  /** The drafts page opened on a bed of the open draft. */
  draftBedEntered: object;
  phoneBedEdited: { bed: BedFocus; inDraft: boolean };
  phoneRecapReturned: object;
  phoneMapOpened: { view: GardenWorkspaceView; bedId?: string; bed?: BedFocus };
  phoneComposterOpened: WithShownState & { composterId: string };
  phoneFocusClosed: object;
  draftListOpened: { bedId?: string };
  /** The open draft was closed elsewhere: the list of drafts opens to choose another. */
  draftClosedElsewhere: object;
  bedMissing: { message: Message };
  /** A draft was chosen in the list of drafts, with the plan asked for earlier opened in it. */
  draftChosen: { plan?: WorkspaceAction };
  draftCopied: object;
  copyStarted: { action: WorkspaceAction; inDraftList: boolean };
  correctionStarted: WithShownState;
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
  /** `draft` opens in a new editor, on the bed `bedId` when the draft has it. */
  draftOpened: { draft: GardenDraft; bedId?: string };
  /** The open draft was saved as `draft`; a save of another draft changes nothing. */
  openDraftSaved: { draft: GardenDraft };
  /** The open draft was closed or removed: the editor closes, and the plan with it. */
  openDraftGone: object;
  /** The editor opens the bed `id` of the open draft, or the garden with none. */
  bedOpened: { id?: string };
  /** A correction starts, or its record was read again, with nothing changed yet. */
  correctionOpened: { correction: GardenCorrection };
  /** The correction ended: it was saved or given up. */
  correctionCleared: object;
  /** The correction's editor saved `garden`: it has changes when that differs from the record. */
  correctionSaved: { garden: SavedGarden };
  notesOpened: { location: NotesLocation };
  notesClosed: object;
};

/** A move of the workspace, named for what happened. */
export type WorkspaceEvent<Type extends keyof WorkspacePayloads = keyof WorkspacePayloads> = {
  [Name in Type]: { readonly type: Name } & WorkspacePayloads[Name];
}[Type];

/** What lies outside the model and changes which screen shows. */
export type WorkspaceAround = {
  readonly phoneLayout: boolean;
  /** No other screen covers the workspace. */
  readonly active: boolean;
  readonly fullCalendarOpen: boolean;
  readonly busy: boolean;
};

export type WorkspaceShown = {
  /** The plan of the open draft fills the workspace. */
  readonly draftPlanVisible: boolean;
  readonly phoneVisible: boolean;
  readonly actualStateVisible: boolean;
  readonly draftVisible: boolean;
  /** The drafts show their list, not a draft: the list of drafts is open or no draft is, and no record is corrected. */
  readonly draftListShown: boolean;
  /** Where a dialog shows inside a screen instead of on its own. */
  readonly inlineDialogSurface: WorkspaceAction['surface'];
  readonly editorActive: boolean;
  readonly editorHidden: boolean;
  /** An editor is the screen underneath: Back from the calendar or the catalogue returns to it. */
  readonly editorUnderneath: boolean;
};

const leaveMoves = [
  'actualStatePage',
  'draftsPage',
  'phoneRecap',
  'gardens',
  'calendar',
  'newDraft',
  'correctionClosed',
  'browserCalendar',
  'browserGarden',
] as const;

/**
 * A move that leaves something: Actual state's or the drafts' page, a phone's draft for the
 * recap, the garden for the gardens list or the calendar, a selection for a new draft or
 * correction, the correction editor, and the browser's Back or Forward to the calendar or to
 * another garden.
 */
export type LeaveMove = (typeof leaveMoves)[number];

const leaveSteps = ['forms', 'dialog', 'correction', 'actualState', 'saveDraft', 'move'] as const;

/**
 * What a leave does first, in order: asks about the changed forms (the shared prompt), closes
 * the open dialog, gives up the correction (asked when it has changes), shows Actual state
 * under the calendar, saves the open draft, and makes the move. Without `move` it stays.
 */
export type LeaveStep = (typeof leaveSteps)[number];

/** What is open when a move leaves. */
export type LeaveSituation = { readonly dialog: boolean; readonly correction: boolean };
