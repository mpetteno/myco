/*
 * The props of the Actual state page, grouped by concern: the screen around it, where it can
 * navigate, its calendar, the seedbed, plant records and composters. The workspace builds them.
 * Then what the page shows in one render, which its parts read.
 */

import type { ComponentProps, ReactNode } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { Composter } from '@/domain/layout/composter';
import type { NoteTarget } from '@/domain/notes/notes';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import type { RecordVersion } from '@/domain/records/records';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SelectionAction } from '@/features/actual-state/components/VersionActions';
import type { ActualStateAccess } from '@/features/actual-state/utils/actualStateAccess';
import type { ActualStateFocus } from '@/features/actual-state/utils/actualStateFocus';
import type { BedTool, ActualStatePanels } from '@/features/actual-state/utils/actualStatePanels';
import type { BedFocus, ShownState } from '@/features/actual-state/utils/shownState';
import type { SaveBedName } from '@/features/layout-editor/garden/types/bedNames';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import type { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import type { GardenWorkspaceView } from '@/shared/navigation/address';

/** Opens the notes of an item, or a new note on it; `origin` takes the focus back when they close. */
export type OpenItemNotes = (target: NoteTarget, mode?: 'new', origin?: HTMLElement) => void;

/** Adds work without a draft on a day, on a bed or on the whole garden. */
export type AddActivity = (day: string, bedId?: string) => void;

/** Saves what happened to the plants of an area of a bed. */
export type SavePlantOutcome = (bedId: string, outcome: PlantOutcomeInput) => Promise<void>;

/** The screen the page sits in. */
export type ActualStateScreen = {
  readonly renderHeader: EditorHeaderRenderer;
  readonly view: GardenWorkspaceView;
  readonly busy: boolean;
  /** The day's record is still being read. */
  readonly loading: boolean;
  /** The page is the one shown; on a phone a hidden page keeps no side panel open. */
  readonly visible: boolean;
  readonly phoneLayout?: boolean;
  readonly garden: Pick<SavedGarden, 'id' | 'name' | 'dimensions'>;
};

/** Where the page can go: into a bed, back to the garden, to the drafts, or an action on the day. */
export type ActualStateNavigation = {
  readonly bedFocus?: BedFocus;
  readonly onBedFocus: (bed?: BedFocus) => void;
  readonly onDrafts: () => void;
  readonly settings: GardenSettingsOptions;
  readonly onAction: (action: SelectionAction, shownState: ShownState) => void;
  readonly onAddActivity?: AddActivity;
};

/** The calendar beside the page. */
export type ActualStateCalendar = {
  /** The calendar panel when it is open. */
  readonly panel: ReactNode;
  /** A day from the calendar is under review, so the page's own tools wait. */
  readonly reviewing: boolean;
  readonly onToggle: () => void;
  readonly onClose: () => void;
};

/** The recorded seedbed. */
export type ActualStateSeedbed = {
  readonly events?: readonly SeedbedEvent[];
  readonly loadFailed: boolean;
  readonly onRefresh: () => void;
  readonly onSaveAdjustment: SaveSeedbedAdjustment;
};

/** The recorded garden: plant outcomes, bed names, statistics and the record the garden is in today. */
export type ActualStateRecords = {
  /** The record of the garden as it is now; only it takes new outcomes, bed names and composter fills. */
  readonly currentLayout?: RecordVersion;
  readonly onPlantOutcome?: SavePlantOutcome;
  readonly onBedName?: SaveBedName;
  readonly renderPlantStatistics?: (bedId?: string, areaId?: string) => ReactNode;
  /**
   * The care of an area, or without one how to look after what its bed has; absent unless the
   * garden shown is the latest, which care is asked of.
   */
  readonly renderAreaCare?: (bedId: string, areaId?: string) => ReactNode;
  readonly onReloadPlants?: () => void;
  /**
   * Set while the day shows nothing because its record could not be read, though one stands on
   * or before it: reads the day again.
   */
  readonly onReadDayAgain?: () => void;
};

/** Composters: reading their fill, their notes, and one opened straight from the phone recap. */
export type ActualStateComposters = {
  readonly onRefresh?: () => Promise<void>;
  readonly onNotes?: ComponentProps<typeof PhoneNoteActions>['onOpen'];
  readonly directId?: string;
  readonly onCloseDirect: () => void;
};

/** The page's props, as its hooks read them. */
export type ActualStateProps = {
  readonly shownState: ShownState;
  readonly screen: ActualStateScreen;
  readonly navigation: ActualStateNavigation;
  readonly calendar: ActualStateCalendar;
  readonly seedbed: ActualStateSeedbed;
  readonly records: ActualStateRecords;
  readonly composters: ActualStateComposters;
  readonly onNotes?: OpenItemNotes;
};

type Bed = GardenDocument['beds'][number];

/** What the page shows in one render: its props, its panels and everything derived from them. */
export type ActualStateShown = ActualStateFocus &
  ActualStateAccess & {
    readonly props: ActualStateProps;
    /**
     * The garden of the day as it is drawn: with the turns the drafts plant its areas in, which no
     * record holds. What is saved or compared reads the shown state of `props`.
     */
    readonly scene?: GardenDocument;
    readonly showingSeedbed: boolean;
    readonly calendarOpen: boolean;
    /** The bed in focus. */
    readonly bed?: Bed;
    readonly selectedBed?: Bed;
    readonly selectedComposter?: Composter;
    /** The composter whose panel is open beside the garden. */
    readonly shownComposter?: Composter;
    readonly noteTarget?: NoteTarget;
    readonly panels: ActualStatePanels;
    /** What the bed in focus shows beside it, and whether that panel is open (undefined leaves it to the layout). */
    readonly bedTool: BedTool;
    readonly bedControlsOpen: boolean | undefined;
    readonly summaryActive: boolean;
    readonly gardenSummaryOpen: boolean;
    readonly settingsOpen: boolean;
    /** Garden settings are being saved, so the rest of the page waits. */
    readonly settingsPending: boolean;
  };

/** The add buttons of the page's sidebar; absent when the day offers none. */
export type ActualStateControls = { readonly add: ReactNode };
