/*
 * What the garden workspace is given, and the state its hooks share. Each hook behind
 * useWorkspaceController.ts owns one part of it; the types live here so that the hooks
 * can be put together without importing each other.
 */

import type { RefObject } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { GardenDraft, DraftListItem } from '@/domain/activities/drafts';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/notes';
import type { ListedRecord, RecordWithScene } from '@/domain/records/records';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { GardenCorrection, ShownState } from '@/features/actual-state/utils/shownState';
import type { RecordHistory } from '@/features/garden-workspace/utils/workspaceReads';
import type { EditorBridge } from '@/features/layout-editor/garden/types/editorBridge';
import type { GardenScreenCallbacks } from '@/features/layout-editor/garden/types/gardenScreenCallbacks';
import type { DataError } from '@/shared/errors/dataError';
import type { SaveOutcome } from '@/shared/hooks/useSave';

import type { LeaveMove, StartingView, WorkspaceEvent, WorkspaceModel } from './workspaceModel';

/** What the app's shell does for the garden: the editor's actions, and the moves to the gardens, the calendar and away. */
export type ShellActions = GardenScreenCallbacks & {
  readonly onChooseGardens: () => void;
  readonly onDeleteGarden: (current: SavedGarden) => Promise<void>;
  /** The signed-in editor leaves the shared garden. */
  readonly onLeaveGarden: (current: SavedGarden) => Promise<void>;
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
  /** Opens the notes. Closing them gives the focus back to `origin`, or to what had it. */
  openNotes: (location: NotesLocation, origin?: HTMLElement) => void;
  closeNotes: () => void;
};

/** Where the workspace stands (see utils/workspaceModel.ts), and how a move is sent to it. */
export type WorkspacePosition = WorkspaceModel & {
  /** The model as it stands, for a screen that reads it whole. */
  model: WorkspaceModel;
  /** Where the workspace starts, as the address says, read once when it opens. */
  initialView: StartingView | undefined;
  phoneLayout: boolean;
  /** The phone layout was shown once: its screens stay mounted from then on. */
  phoneVisited: boolean;
  send: (event: WorkspaceEvent) => void;
  /** The state shown of the last render, for a request that ends later. */
  shownStateRef: RefObject<ShownState>;
  /** The bed the next draft chosen in the list of drafts opens on, as last shown: for a request that ends later. */
  bedForNextDraft: () => string | undefined;
};

export type WorkspaceActual = {
  /** The garden as its settings were last saved. */
  garden: SavedGarden;
  /** Keeps the garden's settings as their dialog saved them. */
  settingsSaved: (value: SavedGarden) => void;
  /** The garden as last recorded. */
  actualGarden: SavedGarden;
  actualRecord: RecordWithScene | undefined;
  actualReadError: boolean;
};

/** The reads of the work the workspace asks for: when a garden opens, on Refresh and after its saves. */
export type WorkspaceReads = {
  /**
   * Reads the work and the seedbed now, whatever their age; the first read of a garden joins the
   * one the store has started. Gives the records, or nothing when the work's read failed.
   */
  readWork: (first: boolean) => Promise<readonly ListedRecord[] | undefined>;
  /**
   * Reads the garden as the latest of `records` left it, again when it is the one already read;
   * the first read of a garden joins the one the store has started. Gives its failure.
   */
  readLatestRecord: (records: readonly ListedRecord[], first: boolean) => Promise<DataError | undefined>;
  /** Reads the garden as the latest of `records` left it, unless it is stored and fresh; gives a failure without showing it. */
  fetchLatestRecord: (records: readonly ListedRecord[]) => Promise<void>;
  /** The history made of `records`: their latest is read with the store's own read of it, any other by itself. */
  historyOf: (records: readonly ListedRecord[]) => RecordHistory;
};

export type WorkspaceWork = {
  today: string;
  activities: readonly Activity[];
  records: readonly ListedRecord[];
  /** The records as stored now, for a save that finishes after a refresh changed them. */
  recordsNow: () => readonly ListedRecord[];
  seedbedEvents: readonly SeedbedEvent[] | undefined;
  seedbedError: boolean;
  workLoaded: boolean;
  /** Whether the work failed to load; `workFailure` is its message, kept until a load succeeds. */
  workError: boolean;
  workFailure: string;
  /** Keeps the activities a save answered: each takes the place of the one with its id, or is added. */
  activitiesSaved: (activities: readonly Activity[]) => void;
  /** Keeps an activity a save changed, where it was. */
  activityChanged: (activity: Activity) => void;
  /** Drops an activity a save removed. */
  activityRemoved: (id: string) => void;
  /** Keeps a record a save made: it takes the place of the one with its id, or is added. */
  recordSaved: (record: ListedRecord) => void;
  /** Drops a record a save deleted. */
  recordRemoved: (id: string) => void;
  /**
   * A save made from the full calendar, which may be of another garden's entry: every other
   * garden's work is marked out of date, so the calendar reads it again.
   */
  otherWorkChanged: () => void;
  /**
   * When the garden's records were last marked out of date, 0 before that: those shown
   * changed, by a save or a read, and a record panel that read them earlier says when a read fails.
   */
  recordsMarkedAt: number;
  /**
   * The records of work the store read on its own, which the screen does not show yet: they show
   * once the day shown has followed them (useWorkspaceRefresh.ts).
   */
  pendingRecords: readonly ListedRecord[] | undefined;
  /** When the store read the work it holds back, 0 when it holds none: each new read tries the day again. */
  pendingAt: number;
  /** Shows the work as stored now. */
  showStoredWork: () => void;
  reads: WorkspaceReads;
};

export type WorkspaceDraftList = {
  drafts: readonly DraftListItem[];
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
  draftListed: (draft: DraftListItem) => void;
  /** Takes a removed draft out of the list. */
  draftUnlisted: (id: string) => void;
  /** Reads the list again, as the workspace asks; the garden's first read joins one the store has started. */
  readDrafts: (first: boolean) => Promise<readonly DraftListItem[] | undefined>;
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
  draftEditor: RefObject<EditorBridge | null>;
  /** The open draft as last saved. It changes at once, where `draft` only shows from the next render. */
  savedDraft: () => GardenDraft | undefined;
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
  /** Starts a correction of `record`, with nothing changed yet. */
  correctionOpened: (record: GardenCorrection['record']) => void;
  /** The correction of the last render, emptied at once when the correction ends. */
  correctionRef: RefObject<GardenCorrection | undefined>;
  correctionEditor: RefObject<EditorBridge | null>;
  /** The correction has changes, or a field that is not valid: leaving it asks first. */
  correctionUnsaved: () => boolean;
  isCorrectionDirty: () => boolean;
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
  showFailure: (problem: unknown) => void;
  clearError: () => void;
  /** The workspace is still on screen for the garden it was opened for. */
  isAlive: () => boolean;
  /** Sends one change at a time, with its kept request ids; answers "busy" while another is sent. Never rejects. */
  sendChange: (change: WorkspaceChange) => Promise<SaveOutcome<void>>;
  /** Runs one step at a time, and shows its failure. */
  runExclusive: (operation: () => Promise<void>) => Promise<void>;
};

export type FullCalendarSelection = { garden: SavedGarden; value: ShownState; entry: CalendarEntry };

export type FullCalendarState = {
  fullCalendarOpen: boolean;
  /** The full calendar was opened once: it stays mounted from then on. */
  fullCalendarVisited: boolean;
  fullCalendarSelection: FullCalendarSelection | undefined;
  /** The selected activity shows `value`, what a dialog saved, when one is selected. */
  fullCalendarSelectionShows: (value: ShownState) => void;
  fullCalendarSelectionClosed: () => void;
  openFullCalendar: () => void;
  closeFullCalendar: () => void;
  /** Leaves the calendar for the garden's pages, where a step begun in it goes on. */
  leaveFullCalendar: () => void;
  openFullCalendarEntry: (entry: CalendarEntry) => Promise<void>;
  /** Opens the calendar, if it is not open, and selects the entry in it. */
  openFullCalendarAt: (entry: CalendarEntry) => void;
  /** Reads planned work to record it: answers it when it still is planned, else selects what it is now. Nothing once its card is covered. */
  readWorkToRecord: (entry: CalendarEntry) => Promise<FullCalendarSelection | undefined>;
};

export type WorkspaceHistory = {
  recordsRevision: string;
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
  WorkspacePosition &
  WorkspaceActual &
  WorkspaceWork &
  WorkspaceDraftList &
  WorkspaceDraft &
  WorkspaceCorrection &
  WorkspaceRequests &
  FullCalendarState &
  WorkspaceHistory;

/** The steps every action of the workspace is made of. */
export type WorkspaceSteps = {
  /** Runs `operation` once unsaved work has been saved or given up. */
  whenLeaveAllowed: (operation: () => void) => void;
  /** Like `whenLeaveAllowed`, and saves the open draft first, as one request. */
  saveDraftThen: (operation: (inFront: () => boolean) => Promise<void>) => void;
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
