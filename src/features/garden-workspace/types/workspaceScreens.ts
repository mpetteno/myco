/*
 * What the Actual state and phone screens of the workspace read, in up to four parts: where
 * the navigation model stands, what shows, the data drawn, and the commands, each named for
 * what it does. The workspace builds them (utils/workspaceScreens.ts); a screen reads nothing
 * else of it.
 */

import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { LifecycleStatistics, PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SelectionAction } from '@/features/actual-state/components/TimelineSelectionActions';
import type { SaveComposters } from '@/features/actual-state/types/inspectionPage';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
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
import type { NotesLocation } from '@/features/garden-workspace/types/workspaceTypes';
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

/** The values of the screens above and of the drafts screens (types/draftScreens.ts). */
export type ScreenValues = {
  readonly inspection: InspectionScreen;
  readonly phoneRecap: PhoneRecapScreen;
  readonly fullSelection: FullSelectionScreen;
  readonly drafts: DraftsScreen;
  readonly draftEditor: DraftEditorScreen;
  readonly correctionEditor: CorrectionEditorScreen;
  readonly draftActions: DraftActionsScreen;
};
