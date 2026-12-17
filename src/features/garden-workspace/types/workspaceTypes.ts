/*
 * What the garden workspace is given, and the state its hooks share. Each hook behind
 * useWorkspaceController.ts owns one part of it; the types live here so that the hooks
 * can be put together without importing each other.
 */

import type { Dispatch, RefObject, SetStateAction } from 'react';

import type { GardenDraft, GardenDraftSummary, PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { TimelineAction } from '@/features/actual-state/types/timelineAction';
import type { BedFocus, GardenCorrection, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { DraftHistory } from '@/features/drafts/hooks/draftHistory';
import type { HistoryDraftBridge } from '@/features/layout-editor/garden/types/editorBridge';
import type { GardenEditorActions } from '@/features/layout-editor/garden/types/gardenEditorActions';
import type { GardenPlace, GardenWorkspacePage, GardenWorkspaceView } from '@/shared/navigation/address';

export type WorkspaceProps = GardenEditorActions & {
  garden: SavedGarden;
  /** False while another screen covers the workspace. */
  active?: boolean;
  pickerOpen: boolean;
  onChooseGardens: () => void;
  onDeleteGarden: (current: SavedGarden) => Promise<void>;
  /** The signed-in editor leaves the shared garden. */
  onLeaveGarden: (current: SavedGarden) => Promise<void>;
  /**
   * The full calendar is the app's: whether it shows, and how to leave it. `onShowGarden` leaves
   * it for the garden's pages, as a step begun there does.
   */
  fullCalendar: { active: boolean; onBack: () => void; onShowGarden: () => void; backLabel: string };
  onOpenCalendar: () => void;
};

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

type Setter<Value> = Dispatch<SetStateAction<Value>>;

export type NotesLocation = {
  target?: NoteTarget;
  defaultTarget?: NoteTarget;
  startInForm?: boolean;
  backLabel?: string;
};

export type WorkspaceNotes = {
  notes: NotesLocation | undefined;
  setNotes: Setter<NotesLocation | undefined>;
  externalNoteRevision: number;
  setExternalNoteRevision: Setter<number>;
  /** Opens the notes. Closing them gives the focus back to `origin`, or to what had it. */
  openNotes: (location: NotesLocation, origin?: HTMLElement) => void;
};

export type PhoneInspection = { bedId?: string; composterId?: string };

export type WorkspacePhone = {
  phone: boolean;
  /** The phone layout was shown once: its screens stay mounted from then on. */
  phoneVisited: boolean;
  phoneInspection: PhoneInspection | undefined;
  setPhoneInspection: Setter<PhoneInspection | undefined>;
  phoneBedEdit: BedFocus | undefined;
  setPhoneBedEdit: Setter<BedFocus | undefined>;
  bedDraftError: string | undefined;
  setBedDraftError: Setter<string | undefined>;
};

export type ActivityReturn = { date: string; view: GardenWorkspaceView; bed?: BedFocus };

/** The page, the view of Actual state and the draft a workspace starts on. */
export type StartingView = Pick<GardenPlace, 'page' | 'view' | 'draftId'>;

export type WorkspaceView = {
  /** Where the workspace starts, as the address says, read once when it opens. */
  initialView: StartingView | undefined;
  page: GardenWorkspacePage;
  setPage: Setter<GardenWorkspacePage>;
  gardenView: GardenWorkspaceView;
  setGardenView: Setter<GardenWorkspaceView>;
  inspection: GardenInspection;
  setInspection: Setter<GardenInspection>;
  /** The inspection of the last render, for a request that ends later. */
  inspectionRef: RefObject<GardenInspection>;
  /** The calendar day an activity was opened from, to go back to. */
  activityReturn: ActivityReturn | undefined;
  setActivityReturn: Setter<ActivityReturn | undefined>;
  inspectionBed: BedFocus | undefined;
  setInspectionBed: Setter<BedFocus | undefined>;
};

export type WorkspaceActual = {
  metadata: SavedGarden;
  setMetadata: Setter<SavedGarden>;
  /** The garden as last recorded. */
  actualGarden: SavedGarden;
  setActualGarden: Setter<SavedGarden>;
  actualRecord: GardenEventSnapshot | undefined;
  setActualRecord: Setter<GardenEventSnapshot | undefined>;
  actualReadError: boolean;
  setActualReadError: Setter<boolean>;
  actualAttempt: number;
  setActualAttempt: Setter<number>;
};

export type WorkspaceWork = {
  today: string;
  tasks: readonly PlannedTask[];
  setTasks: Setter<readonly PlannedTask[]>;
  events: readonly WorkEvent[];
  setEvents: Setter<readonly WorkEvent[]>;
  /** The events as last shown, for a save that finishes after a refresh changed them. */
  eventsNow: () => readonly WorkEvent[];
  seedbedEvents: readonly SeedbedEvent[] | undefined;
  setSeedbedEvents: Setter<readonly SeedbedEvent[] | undefined>;
  seedbedError: boolean;
  setSeedbedError: Setter<boolean>;
  workLoaded: boolean;
  setWorkLoaded: Setter<boolean>;
  /** Whether the last work load failed; `workFailure` is its message, kept until a load succeeds. */
  workError: boolean;
  workFailure: string;
  setWorkFailure: Setter<string>;
};

export type WorkspaceDraftList = {
  drafts: readonly GardenDraftSummary[];
  setDrafts: Setter<readonly GardenDraftSummary[]>;
  loaded: boolean;
  setLoaded: Setter<boolean>;
  draftListError: string;
  setDraftListError: Setter<string>;
  /** The draft that was open when the workspace was last left, opened again once the list loads. */
  restoreDraftId: string | undefined;
  setRestoreDraftId: Setter<string | undefined>;
  /** Why the draft to open again did not open: it is closed, or it is gone. Until a draft opens. */
  unopenedDraft: 'closed' | 'gone' | undefined;
  /** The draft to open again did not open, for the reason given; with none, a draft has opened. */
  reportUnopenedDraft: (reason?: 'closed' | 'gone') => void;
};

export type WorkspaceDraft = {
  draft: GardenDraft | undefined;
  setDraft: Setter<GardenDraft | undefined>;
  bedToOpen: { id: string } | undefined;
  setBedToOpen: Setter<{ id: string } | undefined>;
  editorRevision: number;
  setEditorRevision: Setter<number>;
  editor: RefObject<HistoryDraftBridge | null>;
  /** The open draft as last saved. It changes at once, where `draft` only shows from the next render. */
  selectedDraft: () => GardenDraft | undefined;
  setSelectedDraft: (value: GardenDraft | undefined) => void;
  /** The bed the next draft chosen in the picker opens on. */
  pickerBed: () => string | undefined;
  setPickerBed: (bedId: string | undefined) => void;
};

export type WorkspaceCorrection = {
  correction: GardenCorrection | undefined;
  setCorrection: Setter<GardenCorrection | undefined>;
  /** The correction of the last render, emptied at once when the correction ends. */
  correctionRef: RefObject<GardenCorrection | undefined>;
  corrector: RefObject<HistoryDraftBridge | null>;
  /** The correction has changes, or a field that is not valid: leaving it asks first. */
  correctionUnsaved: () => boolean;
  isCorrectionDirty: () => boolean;
  setCorrectionValid: (valid: boolean) => void;
  /** Starts a correction with nothing changed yet. */
  restartCorrection: () => void;
  clearCorrection: () => void;
  correctionSaved: (current: SavedGarden) => void;
};

export type WorkspaceRequests = {
  busy: boolean;
  reading: boolean;
  setReading: Setter<boolean>;
  refreshing: boolean;
  setRefreshing: Setter<boolean>;
  error: string;
  setError: Setter<string>;
  isBusy: () => boolean;
  /** The workspace is still on screen for the garden it was opened for. */
  isAlive: () => boolean;
  /** The number of the latest inspection read: an answer to an older one is dropped. */
  inspectionRequest: () => number;
  nextInspectionRequest: () => number;
  /** The token of a request, the same while its key is, so a retry is recognised as the same request. */
  token: (key: string) => string;
  forgetToken: (key: string) => void;
  fail: (problem: unknown) => void;
  /** Runs one request at a time, and shows its failure. */
  run: (operation: () => Promise<void>) => Promise<void>;
};

export type WorkspaceDialogs = {
  action: WorkspaceAction | undefined;
  setAction: Setter<WorkspaceAction | undefined>;
  chooserOpen: boolean;
  setChooserOpen: Setter<boolean>;
  draftActionsOpen: boolean;
  setDraftActionsOpen: Setter<boolean>;
  inspectionCalendar: boolean;
  setInspectionCalendar: Setter<boolean>;
  /** Asks whether to give up a correction; `run` goes on once it is. */
  discard: { run: () => void } | undefined;
  setDiscard: Setter<{ run: () => void } | undefined>;
  /** A plan asked for from the full calendar, waiting for a draft to be chosen. */
  requestedPlan: { date: string; title?: string } | undefined;
  setRequestedPlan: Setter<{ date: string; title?: string } | undefined>;
};

export type FullSelection = { garden: SavedGarden; value: GardenInspection; entry: WorkEntry };

export type WorkspaceFull = {
  fullOpen: boolean;
  /** The full calendar was opened once: it stays mounted from then on. */
  fullVisit: boolean;
  fullRevision: number;
  setFullRevision: Setter<number>;
  fullSelection: FullSelection | undefined;
  setFullSelection: Setter<FullSelection | undefined>;
  openFullCalendar: () => void;
  closeFullCalendar: () => void;
  /** Leaves the calendar for the garden's pages, where a step begun in it goes on. */
  leaveFullCalendar: () => void;
  openFullEntry: (entry: WorkEntry) => Promise<void>;
};

export type WorkspaceHistory = {
  draftHistory: DraftHistory;
  requestHistory: () => void;
  historyRevision: string;
  draftError: string | null;
  onSaveError: (value: string | null) => void;
};

/** The props, the state and the requests of the workspace. */
export type WorkspaceState = {
  props: WorkspaceProps;
  /** The signed-in user's id, read from the session. */
  userId: string;
} & WorkspaceNotes &
  WorkspacePhone &
  WorkspaceView &
  WorkspaceActual &
  WorkspaceWork &
  WorkspaceDraftList &
  WorkspaceDraft &
  WorkspaceCorrection &
  WorkspaceRequests &
  WorkspaceDialogs &
  WorkspaceFull &
  WorkspaceHistory;

/** The steps every action of the workspace is made of. */
export type WorkspaceSteps = {
  /** Runs `operation` once unsaved work has been saved or given up. */
  request: (operation: () => void) => void;
  /** Like `request`, and saves the open draft first, as one request. */
  guarded: (operation: () => Promise<void>) => void;
  /** Saves the open draft, and gives its layout as saved. */
  flushDraft: () => Promise<SavedGarden | undefined>;
  /** Opens a loaded draft in the editor, on `bedId` when the draft has that bed. */
  adoptDraft: (value: GardenDraft, bedId?: string) => void;
};

/** Everything the hooks of the workspace share. */
export type Workspace = WorkspaceState & WorkspaceSteps;
