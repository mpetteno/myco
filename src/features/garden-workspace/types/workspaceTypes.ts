/*
 * What the garden workspace is given, and the state its hooks share. Each hook behind
 * useWorkspaceController.ts owns one part of it; the types live here so that the hooks
 * can be put together without importing each other.
 */

import type { RefObject } from 'react';

import type { GardenDraft, GardenDraftSummary, PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { GardenCorrection, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { HistoryDraftBridge } from '@/features/layout-editor/garden/types/editorBridge';
import type { GardenEditorActions } from '@/features/layout-editor/garden/types/gardenEditorActions';
import type { DataError } from '@/shared/errors/dataError';
import type { SaveOutcome } from '@/shared/hooks/useSave';

import type { LeaveMove, StartingView, WorkspaceEvent, WorkspaceModel } from './workspaceModel';

/** What the app's shell does for the garden: the editor's actions, and the moves to the gardens, the calendar and away. */
export type ShellActions = GardenEditorActions & {
  readonly onChooseGardens: () => void;
  readonly onDeleteGarden: (current: SavedGarden) => Promise<void>;
  /** The signed-in editor leaves the shared garden. */
  readonly onLeaveGarden: (current: SavedGarden) => Promise<void>;
  readonly onOpenCalendar: () => void;
};

/**
 * The full calendar is the app's: whether it shows, and how to leave it. `onShowGarden` leaves
 * it for the garden's pages, as a step begun there does.
 */
export type FullCalendarFrame = {
  readonly active: boolean;
  readonly onBack: () => void;
  readonly onShowGarden: () => void;
  readonly backLabel: string;
};

export type WorkspaceProps = {
  garden: SavedGarden;
  /** False while another screen covers the workspace. */
  active?: boolean;
  shell: ShellActions;
  fullCalendar: FullCalendarFrame;
};

export type NotesLocation = {
  target?: NoteTarget;
  defaultTarget?: NoteTarget;
  startInForm?: boolean;
  backLabel?: string;
};

export type WorkspaceNotes = {
  notes: NotesLocation | undefined;
  /** Counts the notes changed in the panel, for the phone's own lists of notes to read again. */
  externalNoteRevision: number;
  /** Opens the notes. Closing them gives the focus back to `origin`, or to what had it. */
  openNotes: (location: NotesLocation, origin?: HTMLElement) => void;
  closeNotes: () => void;
  /** A note was changed in the panel. */
  noteChanged: () => void;
};

/** Where the workspace stands (see utils/workspaceModel.ts), and how a move is sent to it. */
export type WorkspaceNavigation = WorkspaceModel & {
  /** The model as it stands, for a screen that reads it whole. */
  model: WorkspaceModel;
  /** Where the workspace starts, as the address says, read once when it opens. */
  initialView: StartingView | undefined;
  phone: boolean;
  /** The phone layout was shown once: its screens stay mounted from then on. */
  phoneVisited: boolean;
  send: (event: WorkspaceEvent) => void;
  /** The inspection of the last render, for a request that ends later. */
  inspectionRef: RefObject<GardenInspection>;
  /** The bed the next draft chosen in the picker opens on, as last shown: for a request that ends later. */
  pickerBed: () => string | undefined;
};

export type WorkspaceActual = {
  /** The garden as its settings were last saved. */
  metadata: SavedGarden;
  /** Keeps the garden's settings as their dialog saved them. */
  settingsSaved: (value: SavedGarden) => void;
  /** The garden as last recorded. */
  actualGarden: SavedGarden;
  actualRecord: GardenEventSnapshot | undefined;
  actualReadError: boolean;
};

/** The reads of the work the workspace asks for: when a garden opens, on Refresh and after its saves. */
export type WorkspaceReads = {
  /**
   * Reads the work and the seedbed now, whatever their age; the first read of a garden joins the
   * one the store has started. Gives the recorded events, or nothing when the work's read failed.
   */
  readWork: (first: boolean) => Promise<readonly WorkEvent[] | undefined>;
  /**
   * Reads the garden as the latest of `events` left it, again when it is the one already read;
   * the first read of a garden joins the one the store has started. Gives its failure.
   */
  readLatestRecord: (events: readonly WorkEvent[], first: boolean) => Promise<DataError | undefined>;
  /** Reads the garden as the latest of `events` left it, unless it is stored and fresh; gives a failure without showing it. */
  fetchLatestRecord: (events: readonly WorkEvent[]) => Promise<void>;
};

export type WorkspaceWork = {
  today: string;
  tasks: readonly PlannedTask[];
  events: readonly WorkEvent[];
  /** The events as stored now, for a save that finishes after a refresh changed them. */
  eventsNow: () => readonly WorkEvent[];
  seedbedEvents: readonly SeedbedEvent[] | undefined;
  seedbedError: boolean;
  workLoaded: boolean;
  /** Whether the work failed to load; `workFailure` is its message, kept until a load succeeds. */
  workError: boolean;
  workFailure: string;
  /** Keeps the tasks a save answered: each takes the place of the one with its id, or is added. */
  tasksSaved: (tasks: readonly PlannedTask[]) => void;
  /** Keeps a task a save changed, where it was. */
  taskChanged: (task: PlannedTask) => void;
  /** Drops a task a save removed. */
  taskRemoved: (id: string) => void;
  /** Keeps an event a save recorded: it takes the place of the one with its id, or is added. */
  eventSaved: (event: WorkEvent) => void;
  /** Drops an event a save deleted. */
  eventRemoved: (id: string) => void;
  /**
   * When the garden's records were last marked out of date, 0 before that: the events shown
   * changed, by a save or a read, and a record panel that read them earlier says when a read fails.
   */
  recordsMarkedAt: number;
  /**
   * The events of work the store read on its own, which the screen does not show yet: they show
   * once the inspected day has followed them (useWorkspaceRefresh.ts).
   */
  pendingEvents: readonly WorkEvent[] | undefined;
  /** When the store read the work it holds back, 0 when it holds none: each new read tries the day again. */
  pendingAt: number;
  /** Shows the work as stored now. */
  showStoredWork: () => void;
  reads: WorkspaceReads;
};

export type WorkspaceDraftList = {
  drafts: readonly GardenDraftSummary[];
  /** A read of the list has answered, whoever asked for it. */
  answered: boolean;
  /** The list has answered, and the draft to open again has opened or said why not. */
  loaded: boolean;
  /** Why the list could not be read, worded; empty when nothing is to be said. */
  draftListError: string;
  /** The draft that was open when the workspace was last left, opened again on the list's first answer. */
  restoreDraftId: string | undefined;
  /** No draft opens again by itself from now on: one has opened, or the list's first answer came. */
  restoreDone: () => void;
  /** Puts a draft the app saved or read in the list, keeping what only the list knows of its creator. */
  draftListed: (draft: GardenDraftSummary) => void;
  /** Takes a removed draft out of the list. */
  draftUnlisted: (id: string) => void;
  /** Reads the list again, as the workspace asks; the garden's first read joins one the store has started. */
  readDrafts: (first: boolean) => Promise<readonly GardenDraftSummary[] | undefined>;
  /** Why the draft to open again did not open: it is closed, or it is gone. Until a draft opens. */
  unopenedDraft: 'closed' | 'gone' | undefined;
  /** The draft to open again did not open, for the reason given; with none, a draft has opened. */
  reportUnopenedDraft: (reason?: 'closed' | 'gone') => void;
};

export type WorkspaceDraft = {
  /** The open draft as the editor opened it; a rename shows its new title. */
  draft: GardenDraft | undefined;
  bedToOpen: { id: string } | undefined;
  /** Counts the drafts opened: the editor starts again on each. */
  editorRevision: number;
  editor: RefObject<HistoryDraftBridge | null>;
  /** The open draft as last saved. It changes at once, where `draft` only shows from the next render. */
  selectedDraft: () => GardenDraft | undefined;
  /** `value` opens in a new editor, on the bed `bedId` when the draft has it. */
  draftOpened: (value: GardenDraft, bedId?: string) => void;
  /** The open draft was saved as `value`; a save of another draft changes nothing. */
  openDraftSaved: (value: GardenDraft) => void;
  /** The open draft was closed or removed: the editor closes. */
  openDraftGone: () => void;
  /** The editor opens the bed `id` of the open draft, or the garden with none. */
  bedOpened: (id?: string) => void;
};

export type WorkspaceCorrection = {
  correction: GardenCorrection | undefined;
  /** Starts a correction of `event`, with nothing changed yet. */
  correctionOpened: (event: GardenCorrection['event']) => void;
  /** The correction of the last render, emptied at once when the correction ends. */
  correctionRef: RefObject<GardenCorrection | undefined>;
  corrector: RefObject<HistoryDraftBridge | null>;
  /** The correction has changes, or a field that is not valid: leaving it asks first. */
  correctionUnsaved: () => boolean;
  isCorrectionDirty: () => boolean;
  setCorrectionValid: (valid: boolean) => void;
  clearCorrection: () => void;
  correctionSaved: (current: SavedGarden) => void;
};

/**
 * A change the workspace sends. `key` names the change and what it sends, without its ids: a
 * change sent again under the same key, from any screen, takes the same request ids, so the
 * database answers it with what it did. A step that sends no request id has no key.
 */
export type WorkspaceChange = {
  readonly key?: string;
  /** How many request ids `send` needs: one, unless given. */
  readonly ids?: number;
  readonly send: (ids: readonly string[]) => Promise<void>;
};

export type WorkspaceRequests = {
  /** A change or a step is being sent: one at a time. */
  busy: boolean;
  /** Why the last step or read failed, in the language shown; empty when nothing failed. */
  error: string;
  /** Shows why a step or a read failed. */
  fail: (problem: unknown) => void;
  clearError: () => void;
  /** The workspace is still on screen for the garden it was opened for. */
  isAlive: () => boolean;
  /** Sends one change at a time, with its kept request ids; answers "busy" while another is sent. Never rejects. */
  sendChange: (change: WorkspaceChange) => Promise<SaveOutcome<void>>;
  /** Runs one step at a time, and shows its failure. */
  run: (operation: () => Promise<void>) => Promise<void>;
};

export type FullSelection = { garden: SavedGarden; value: GardenInspection; entry: WorkEntry };

export type WorkspaceFull = {
  fullOpen: boolean;
  /** The full calendar was opened once: it stays mounted from then on. */
  fullVisit: boolean;
  /** Counts the changes made to the work from the full calendar, so it reads the work again. */
  fullRevision: number;
  /** The work was changed from the full calendar. */
  fullWorkChanged: () => void;
  fullSelection: FullSelection | undefined;
  /** The selected activity shows `value`, what a dialog saved, when one is selected. */
  fullSelectionShows: (value: GardenInspection) => void;
  fullSelectionClosed: () => void;
  openFullCalendar: () => void;
  closeFullCalendar: () => void;
  /** Leaves the calendar for the garden's pages, where a step begun in it goes on. */
  leaveFullCalendar: () => void;
  openFullEntry: (entry: WorkEntry) => Promise<void>;
};

export type WorkspaceHistory = {
  historyRevision: string;
  /** The failure of the draft's save, which the workspace words while the editor is not shown. */
  draftError: DataError | null;
  onSaveError: (failure: DataError | null) => void;
};

/** The props, the state and the requests of the workspace. */
export type WorkspaceState = {
  props: WorkspaceProps;
  /** The signed-in user's id, read from the session. */
  userId: string;
} & WorkspaceNotes &
  WorkspaceNavigation &
  WorkspaceActual &
  WorkspaceWork &
  WorkspaceDraftList &
  WorkspaceDraft &
  WorkspaceCorrection &
  WorkspaceRequests &
  WorkspaceFull &
  WorkspaceHistory;

/** The steps every action of the workspace is made of. */
export type WorkspaceSteps = {
  /** Runs `operation` once unsaved work has been saved or given up. */
  request: (operation: () => void) => void;
  /** Like `request`, and saves the open draft first, as one request. */
  guarded: (operation: () => Promise<void>) => void;
  /**
   * Makes a move that leaves something once the steps of its row in `leaveSteps` are done (see
   * utils/workspaceModel.ts): `then` is the move, run at once, after a question, or inside the
   * request that saves the open draft.
   */
  leave: (move: LeaveMove, then?: () => void | Promise<void>) => void;
  /**
   * `leave` for a check of the browser's Back or Forward: true when the steps are done at once
   * and the move may happen; otherwise the move is held, and `go` makes it once they are done.
   */
  browserLeave: (move: LeaveMove, go: () => void) => boolean;
  /** Saves the open draft, and gives its layout as saved. */
  flushDraft: () => Promise<SavedGarden | undefined>;
  /** Opens a loaded draft in the editor, on `bedId` when the draft has that bed. */
  adoptDraft: (value: GardenDraft, bedId?: string) => void;
};
