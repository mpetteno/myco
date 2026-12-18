/*
 * What the screens of the workspace read, in up to four parts: where the navigation model
 * stands, what shows, the data drawn, and the commands, each named for what it does. Here are
 * Actual state, the phone's screens, the full calendar, the planner alone and the open dialog;
 * the drafts screens are in types/draftScreens.ts. The workspace builds them
 * (utils/workspaceScreens.ts); a screen reads nothing else of it.
 */

import type { RefObject } from 'react';

import type { GardenDraft, PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { LifecycleStatistics, PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SelectionAction } from '@/features/actual-state/components/TimelineSelectionActions';
import type { SaveComposters } from '@/features/actual-state/types/inspectionPage';
import type { TimelineSubmit } from '@/features/actual-state/types/timelineAction';
import type { BedFocus, GardenCorrection, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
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
import type { WorkspaceModel, WorkspaceShown } from '@/features/garden-workspace/types/workspaceModel';
import type { FullSelection, NotesLocation } from '@/features/garden-workspace/types/workspaceTypes';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';

/** What shows, with the two facts around it that every screen reads. */
export type ScreenShown = WorkspaceShown & {
  readonly phone: boolean;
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
export type InspectionData = {
  readonly garden: SavedGarden;
  readonly entries: readonly WorkEntry[];
  readonly events: readonly WorkEvent[];
  readonly seedbedEvents: readonly SeedbedEvent[] | undefined;
  readonly seedbedError: boolean;
  /** The latest record, as of today. */
  readonly currentEvent: WorkEvent | null;
  /** The inspected record, when it is the latest: plant outcomes are saved on it. */
  readonly currentInspection: GardenEventSnapshot | undefined;
  readonly workLoaded: boolean;
  readonly workError: boolean;
  /** A change is being sent. */
  readonly busy: boolean;
  /** The day shown is being read. */
  readonly reading: boolean;
  /** A refresh is reading the work. */
  readonly refreshing: boolean;
  /** The statistics of the inspected day. */
  readonly statistics: PlantStatisticsData;
};

/** What Actual state and its calendar do. */
export type InspectionCommands = {
  readonly settings: GardenSettingsOptions;
  readonly focusBed: (bed: BedFocus | undefined) => void;
  readonly openDrafts: () => void;
  /** Opens the dialog for an action on the inspected selection; a revision opens the calendar too, where it shows. */
  readonly act: (kind: SelectionAction, selection: GardenInspection) => void;
  readonly toggleCalendar: () => void;
  readonly closeCalendar: () => void;
  readonly openFullCalendar: () => void;
  readonly showDate: (date: string) => void;
  readonly showToday: () => void;
  readonly returnToCalendarDay: (date: string) => void;
  readonly showCalendarRecord: (event: WorkEvent) => void;
  /** Opens an activity of the calendar, on its bed when it has one. */
  readonly openEntry: (entry: WorkEntry) => void;
  /** Reads the work and the inspected day again. */
  readonly refreshDay: () => void;
  /** Reads the work again, and leaves the day as it is. */
  readonly refreshWork: () => void;
  /** Reads the work again, and shows the garden as recorded today. */
  readonly refreshToday: () => Promise<void>;
  readonly saveSeedbedAdjustment: SaveSeedbedAdjustment;
  readonly savePlantOutcome: (layout: GardenEventSnapshot, bedId: string, outcome: PlantOutcomeInput) => Promise<void>;
  readonly saveComposters: SaveComposters;
  readonly openNotes: (location: NotesLocation, origin?: HTMLElement) => void;
  /** Closes the composter a phone opened on its own, back to the recap. */
  readonly closeDirectComposter: () => void;
};

/** Actual state, with its calendar. */
export type InspectionScreen = {
  readonly model: WorkspaceModel;
  readonly shown: ScreenShown;
  readonly data: InspectionData;
  readonly commands: InspectionCommands;
};

/** The recap a phone opens on. */
export type PhoneRecapScreen = {
  readonly shown: ScreenShown;
  readonly data: {
    readonly place: PhonePlace;
    readonly status: PhoneStatus;
    readonly work: Pick<PhoneWork, 'entries' | 'seedbedEvents' | 'externalNoteRevision'>;
    readonly statistics: PlantStatisticsData;
  };
  readonly commands: PhoneActions;
};

/** On a phone, the activity selected in the full calendar. */
export type FullSelectionScreen = {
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
    readonly act: (kind: SelectionAction, selection: GardenInspection, garden: SavedGarden) => void;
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
  /** Counts the changes made to the work from the calendar, so it reads the work again. */
  readonly revision: number;
  /** The day it opens on: the day Actual state shows. */
  readonly initialDay: string;
  /** The activity selected in it. */
  readonly selection: FullSelection | undefined;
};

/** What the calendar of all gardens does. */
export type FullCalendarCommands = {
  readonly close: () => void;
  readonly openEntry: (entry: WorkEntry) => Promise<void>;
  /** Plans an activity on a day, in a draft chosen first. */
  readonly plan: (day: string, title?: string) => void;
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
export type StandalonePlannerCommands = {
  /** Closes the planner, once its changes are saved or given up. */
  readonly close: () => void;
};

/** The plan of the open draft, filling the workspace. */
export type StandalonePlannerScreen = {
  readonly shown: ScreenShown;
  readonly data: {
    /** A change is being sent. */
    readonly busy: boolean;
  };
  readonly commands: StandalonePlannerCommands;
  /**
   * The planner's heading, which the workspace focuses when the planner opens. A part of its
   * own: the React Compiler takes an object a ref is read from for a ref.
   */
  readonly heading: RefObject<HTMLHeadingElement | null>;
};

/** What the open dialog draws. */
export type ActionFormData = {
  readonly draft: GardenDraft | undefined;
  readonly seedbedEvents: readonly SeedbedEvent[] | undefined;
};

/** What the open dialog does. */
export type ActionFormCommands = {
  readonly close: () => void;
  /** Opens a draft the planner saved, on the bed the plan is for. */
  readonly draftChanged: (value: GardenDraft) => void;
  /** The planner removed a planned activity. */
  readonly unplanned: (id: string) => void;
  /** The planner saved activities, and closes when `close` says so; Actual state is read again. */
  readonly planSaved: (tasks: readonly PlannedTask[], close: boolean) => void;
  readonly submit: TimelineSubmit;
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
  readonly targets: readonly NoteTarget[];
  /** The places of the notes cannot be listed: the garden as recorded is not known. */
  readonly locationsUnavailable: boolean;
  /** The phone recap was shown once: it stays mounted from then on. */
  readonly phoneVisited: boolean;
  readonly fullOpen: boolean;
  /** The full calendar was opened once: it stays mounted from then on. */
  readonly fullVisit: boolean;
  /** The workspace's error, or nothing. */
  readonly feedbackMessage: string | false | null;
  /** A refresh is reading the work. */
  readonly refreshing: boolean;
};

/** What the workspace page does itself. */
export type PageCommands = {
  /** Clears the error and reads everything again. */
  readonly retry: () => void;
  /** Gives up planning in a draft still to be chosen. */
  readonly cancelPlanPrompt: () => void;
  /** Gives up the correction's changes, and goes on with what asked. */
  readonly discard: () => void;
  /** Keeps the correction's changes. */
  readonly stay: () => void;
  readonly closeNotes: () => void;
  readonly noteChanged: () => void;
  readonly chooseGardens: () => void;
  /** Opens the full calendar from a menu of the garden, after the workspace's own steps. */
  readonly openCalendar: () => void;
  /** Reads again what the places of the notes are listed from. */
  readonly retryLocations: () => void;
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
  readonly inspection: InspectionScreen;
  readonly phoneRecap: PhoneRecapScreen;
  readonly fullSelection: FullSelectionScreen;
  readonly drafts: DraftsScreen;
  readonly draftEditor: DraftEditorScreen;
  readonly correctionEditor: CorrectionEditorScreen;
  readonly draftActions: DraftActionsScreen;
  readonly fullCalendar: FullCalendarScreen;
  readonly standalonePlanner: StandalonePlannerScreen;
  readonly actionForm: ActionFormScreen;
};
