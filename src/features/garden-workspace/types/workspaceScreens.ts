/*
 * What the screens of the workspace read, in up to four parts: where the navigation model
 * stands, what shows, the data drawn, and the commands, each named for what it does. Here are
 * Actual state, the phone's screens, the full calendar, the planner alone and the open dialog;
 * the drafts screens are in types/draftScreens.ts. The workspace builds them
 * (utils/workspaceScreens.ts); a screen reads nothing else of it.
 */

import type { RefObject } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { GardenDraft } from '@/domain/activities/drafts';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { BedRename } from '@/domain/gardens/bedRename';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { LifecycleStatistics, PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import type { ListedRecord, RecordWithScene } from '@/domain/records/records';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SelectionAction } from '@/features/actual-state/components/VersionActions';
import type { AddActivity } from '@/features/actual-state/types/actualStatePage';
import type { SubmitChange } from '@/features/actual-state/types/gardenChange';
import type { BedFocus, GardenCorrection, ShownState } from '@/features/actual-state/utils/shownState';
import type { CareGarden } from '@/features/calendar/types/careDue';
import type {
  CorrectionEditorScreen,
  DraftActionsScreen,
  DraftEditorScreen,
  DraftsScreen,
} from '@/features/garden-workspace/types/draftScreens';
import type {
  PhoneActions,
  PhonePlace,
  PhoneStatus,
  PhoneWork,
} from '@/features/garden-workspace/types/phoneWorkspace';
import type { NotesLocation, WorkspaceModel, WorkspaceShown } from '@/features/garden-workspace/types/workspaceModel';
import type { FullCalendarSelection } from '@/features/garden-workspace/types/workspaceTypes';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import type { NotesGarden } from '@/features/notes/types/gardenNotes';
import type { SaveWork } from '@/features/records/hooks/workSaveScope';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';

/** What shows, with the two facts around it that every screen reads. */
export type ScreenShown = WorkspaceShown & {
  readonly phoneLayout: boolean;
  /** No other screen covers the workspace. */
  readonly active: boolean;
};

/** The plant statistics a screen draws, and whether they can be trusted. */
export type PlantStatisticsData = {
  readonly value: LifecycleStatistics;
  /** The work has loaded: before that nothing is drawn. */
  readonly loaded: boolean;
  /** A read failed, so the counts may miss some plants. */
  readonly incomplete: boolean;
};

/** What Actual state and the calendar beside it draw. */
export type WorkspaceActualStateData = {
  readonly garden: SavedGarden;
  readonly entries: readonly CalendarEntry[];
  readonly records: readonly ListedRecord[];
  readonly seedbedEvents: readonly SeedbedEvent[] | undefined;
  readonly seedbedError: boolean;
  /** The latest record, as of today. */
  readonly currentRecord: ListedRecord | null;
  /** The record shown, when it is the latest: plant outcomes are saved on it. */
  readonly latestRecordShown: RecordWithScene | undefined;
  /** What the care to do is worked out from. */
  readonly care: CareGarden;
  readonly workLoaded: boolean;
  readonly workError: boolean;
  /** A change is being sent. */
  readonly busy: boolean;
  /** The day shown is being read. */
  readonly reading: boolean;
  /** A refresh is reading the work. */
  readonly refreshing: boolean;
  /** The statistics of the day shown. */
  readonly statistics: PlantStatisticsData;
};

/** What Actual state and its calendar do. */
export type WorkspaceActualStateCommands = {
  readonly settings: GardenSettingsOptions;
  readonly focusBed: (bed: BedFocus | undefined) => void;
  readonly openDrafts: () => void;
  /** Opens the dialog for an action on what is shown; a revision opens the calendar too, where it shows. */
  readonly act: (kind: SelectionAction, selection: ShownState) => void;
  readonly toggleCalendar: () => void;
  readonly closeCalendar: () => void;
  readonly openFullCalendar: () => void;
  readonly showDate: (date: string) => void;
  readonly showToday: () => void;
  readonly returnToCalendarDay: (date: string) => void;
  /** Adds work without a draft on a day, on a bed (the one in focus by default); absent until the garden as last recorded is read. */
  readonly addActivity?: AddActivity;
  /** Opens an activity of the calendar, on its bed when it has one. */
  readonly openEntry: (entry: CalendarEntry) => void;
  /** Reads the work and the day shown again. */
  readonly refreshDay: () => void;
  /** Reads the work again, and leaves the day as it is. */
  readonly refreshWork: () => void;
  /** Reads the work again, and shows the garden as recorded today. */
  readonly refreshToday: () => Promise<void>;
  readonly saveSeedbedAdjustment: SaveSeedbedAdjustment;
  readonly savePlantOutcome: (layout: RecordWithScene, bedId: string, outcome: PlantOutcomeInput) => Promise<void>;
  readonly saveBedName: (layout: RecordWithScene, rename: BedRename) => Promise<void>;
  readonly openNotes: (location: NotesLocation, origin?: HTMLElement) => void;
  /** Closes the composter a phone opened on its own, back to the recap. */
  readonly closeDirectComposter: () => void;
};

/** Actual state, with its calendar. */
export type WorkspaceActualStateParts = {
  readonly model: WorkspaceModel;
  readonly shown: ScreenShown;
  readonly data: WorkspaceActualStateData;
  readonly commands: WorkspaceActualStateCommands;
};

/** The recap a phone opens on. */
export type PhoneRecapScreen = {
  readonly shown: ScreenShown;
  readonly data: {
    readonly place: PhonePlace;
    readonly status: PhoneStatus;
    readonly work: Pick<PhoneWork, 'entries' | 'seedbedEvents' | 'care'>;
    readonly statistics: PlantStatisticsData;
  };
  readonly commands: PhoneActions;
};

/** On a phone, the activity selected in the full calendar. */
export type FullCalendarSelectionScreen = {
  readonly data: {
    readonly gardenId: string;
    /** A change is being sent. */
    readonly busy: boolean;
    /** A change is being sent, or a dialog is open. */
    readonly recordPending: boolean;
    readonly seedbedEvents: readonly SeedbedEvent[] | undefined;
  };
  readonly commands: {
    /** Opens the dialog for an action on the selection, in its garden. */
    readonly act: (kind: SelectionAction, selection: ShownState, garden: SavedGarden) => void;
  };
};

/** What the calendar of all gardens draws. */
export type FullCalendarData = {
  /** The calendar is open. */
  readonly open: boolean;
  /** The garden as recorded, which the calendar shows first. */
  readonly garden: SavedGarden;
  /** The name of the workspace's garden, under the title while nothing of another garden is selected. */
  readonly gardenName: string;
  readonly backLabel: string;
  /** The day it opens on: the day Actual state shows. */
  readonly initialDay: string;
  /** What the care to do of the workspace's garden is worked out from. */
  readonly care: CareGarden;
  /** The activity selected in it. */
  readonly selection: FullCalendarSelection | undefined;
};

/** What the calendar of all gardens does. */
export type FullCalendarCommands = {
  readonly close: () => void;
  readonly openEntry: (entry: CalendarEntry) => Promise<void>;
  /** Opens the dialog that records the work, or the work itself when it is no longer planned. */
  readonly recordEntry: (entry: CalendarEntry) => Promise<void>;
  /** Plans an activity on a day, in a draft chosen first. */
  readonly plan: (day: string, title?: string) => void;
  /** Adds work without a draft on a day; absent until the garden as last recorded is read. */
  readonly addActivity?: (day: string) => void;
  /** Back over the calendar: closes the open dialog, or else the selected activity. */
  readonly back: () => void;
};

/** The calendar of all gardens, and what shows over it. */
export type FullCalendarScreen = {
  readonly shown: ScreenShown;
  readonly data: FullCalendarData;
  readonly commands: FullCalendarCommands;
};

/** What the plan of the open draft does when it fills the workspace. */
export type WorkspaceDraftPlanCommands = {
  /** Closes the planner, once its changes are saved or given up. */
  readonly close: () => void;
};

/** The plan of the open draft, filling the workspace. */
export type WorkspaceDraftPlanParts = {
  readonly shown: ScreenShown;
  readonly data: {
    /** A change is being sent. */
    readonly busy: boolean;
  };
  readonly commands: WorkspaceDraftPlanCommands;
  /**
   * The planner's heading, which the workspace focuses when the planner opens. A part of its
   * own: the React Compiler takes an object a ref is read from for a ref.
   */
  readonly heading: RefObject<HTMLHeadingElement | null>;
};

/** What the open dialog draws. */
export type ActionFormData = {
  readonly draft: GardenDraft | undefined;
  /** Something from the draft is recorded, and nothing from it is on the calendar. */
  readonly draftClosable: boolean;
  readonly seedbedEvents: readonly SeedbedEvent[] | undefined;
  /** How many activities are still planned from the draft; undefined while the work is not read. */
  readonly draftPlannedCount: number | undefined;
  /** Something is saving: no photo is added meanwhile. */
  readonly busy: boolean;
  /** The garden's work, for the final photos of a day in the plan's calendar. */
  readonly entries: readonly CalendarEntry[];
};

/** What the open dialog does. */
export type ActionFormCommands = {
  readonly close: () => void;
  /** Opens a draft the planner saved, on the bed the plan is for. */
  readonly draftChanged: (value: GardenDraft) => void;
  /** The planner removed a planned activity. */
  readonly unplanned: (id: string) => void;
  /** The planner saved activities, and closes when `close` says so; Actual state is read again. */
  readonly planSaved: (activities: readonly Activity[], then: { readonly close: boolean }) => void;
  /** Closes the open draft, and its plan with it. */
  readonly closeDraft: () => void;
  readonly submit: SubmitChange;
  /** Undoes the completed activity the dialog asks about. A failure is thrown for it to show. */
  readonly undo: () => Promise<void>;
  /** Deletes the planned or cancelled activity the dialog asks about. A failure is thrown for it to show. */
  readonly deleteActivity: () => Promise<void>;
  /** The planner undid a completed activity: the work and Actual state are read again. */
  readonly undone: () => void;
};

/** The open dialog: the plan of the open draft, or a dialog that records or changes the work. */
export type ActionFormScreen = {
  readonly model: WorkspaceModel;
  readonly shown: ScreenShown;
  readonly data: ActionFormData;
  readonly commands: ActionFormCommands;
};

/** What the workspace page draws itself, around its screens. */
export type PageData = {
  readonly garden: SavedGarden;
  readonly draft: GardenDraft | undefined;
  readonly correction: GardenCorrection | undefined;
  /** Where the notes are open, while they are. */
  readonly notes: NotesLocation | undefined;
  /** The garden the notes are kept in, and the places a note can be about. */
  readonly notesGarden: NotesGarden;
  /** The phone recap was shown once: it stays mounted from then on. */
  readonly phoneVisited: boolean;
  readonly fullCalendarOpen: boolean;
  /** The full calendar was opened once: it stays mounted from then on. */
  readonly fullCalendarVisited: boolean;
  /** The garden's activities, for today's work. */
  readonly entries: readonly CalendarEntry[];
  /** Whether the activities were read, and whether the last read failed. */
  readonly work: { readonly loaded: boolean; readonly failed: boolean };
  /** What the care to do is worked out from, for today's work. */
  readonly care: CareGarden;
};

/** What the workspace page does itself. */
export type PageCommands = {
  /** Gives up the correction's changes, and goes on with what asked. */
  readonly discard: () => void;
  /** Keeps the correction's changes. */
  readonly stay: () => void;
  readonly closeNotes: () => void;
  readonly chooseGardens: () => void;
  /** Opens the full calendar from a menu of the garden, after the workspace's own steps. */
  readonly openCalendar: () => void;
  /** Opens an activity chosen in today's work, the same way. */
  readonly openWorkEntry: (entry: CalendarEntry) => void;
  /** The workspace's save, which the page offers the forms of recorded work under it. */
  readonly saveWork: SaveWork;
};

/** The workspace page: what it draws itself, around its screens. */
export type PageScreen = {
  readonly model: WorkspaceModel;
  readonly shown: ScreenShown;
  readonly data: PageData;
  readonly commands: PageCommands;
};

/** The values of the screens above and of the drafts screens (types/draftScreens.ts). */
export type ScreenValues = {
  readonly actualState: WorkspaceActualStateParts;
  readonly phoneRecap: PhoneRecapScreen;
  readonly fullCalendarSelection: FullCalendarSelectionScreen;
  readonly drafts: DraftsScreen;
  readonly draftEditor: DraftEditorScreen;
  readonly correctionEditor: CorrectionEditorScreen;
  readonly draftActions: DraftActionsScreen;
  readonly fullCalendar: FullCalendarScreen;
  readonly draftPlanVisible: WorkspaceDraftPlanParts;
  readonly actionForm: ActionFormScreen;
};
