/*
 * The props of the Actual state page, grouped by concern: the screen around it, where it can
 * navigate, its calendar, the seedbed, plant records and composters. The workspace builds them.
 * Then what the page shows in one render, which its parts read.
 */

import type { ComponentProps, ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Composter } from '@/domain/layout/composter';
import type { NoteTarget } from '@/domain/notes/notes';
import type { ComposterChange } from '@/domain/records/composterChange';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import type { RecordVersion } from '@/domain/records/records';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SelectionAction } from '@/features/actual-state/components/VersionActions';
import type { ActualStateAccess } from '@/features/actual-state/utils/actualStateAccess';
import type { ActualStateFocus } from '@/features/actual-state/utils/actualStateFocus';
import type { BedTool, ActualStatePanels } from '@/features/actual-state/utils/actualStatePanels';
import type { BedFocus, ShownState } from '@/features/actual-state/utils/shownState';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import type { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import type { DataError } from '@/shared/errors/dataError';
import type { GardenWorkspaceView } from '@/shared/navigation/address';

/** Opens the notes of an item, or a new note on it; `origin` takes the focus back when they close. */
export type OpenItemNotes = (target: NoteTarget, mode?: 'new', origin?: HTMLElement) => void;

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
  readonly garden: Pick<GardenDocument, 'name' | 'dimensions'>;
};

/** Where the page can go: into a bed, back to the garden, to the drafts, or an action on the day. */
export type ActualStateNavigation = {
  readonly bedFocus?: BedFocus;
  readonly onBedFocus: (bed?: BedFocus) => void;
  readonly onDrafts: () => void;
  readonly settings: GardenSettingsOptions;
  readonly onAction: (action: SelectionAction, shownState: ShownState) => void;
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

/** Plant records: outcomes, statistics and the record the garden is in today. */
export type ActualStateRecords = {
  /** The record of the garden as it is now; only it takes new outcomes and composter fills. */
  readonly currentLayout?: RecordVersion;
  readonly onPlantOutcome?: SavePlantOutcome;
  readonly renderPlantStatistics?: (bedId?: string, areaId?: string) => ReactNode;
  readonly onReloadPlants?: () => void;
};

/**
 * Saves the composters and resolves to the failure, or null, for the form that asked.
 * A change with no form (a drag) passes `inBanner`, and its failure shows in the workspace banner.
 * `savedId` is the composter a form saved: the page then says it was saved and selects it.
 */
export type SaveComposters = (
  composters: readonly Composter[],
  change: ComposterChange,
  options?: { readonly inBanner?: boolean; readonly savedId?: string },
) => Promise<DataError | null>;

/** Composters: saving them, reading their fill, their notes, and one opened straight from the phone recap. */
export type ActualStateComposters = {
  readonly onSave?: SaveComposters;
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
    readonly scene?: GardenDocument;
    readonly showingSeedbed: boolean;
    readonly calendarOpen: boolean;
    /** The bed in focus. */
    readonly bed?: Bed;
    readonly selectedBed?: Bed;
    readonly selectedComposter?: Composter;
    readonly editingComposter?: Composter;
    readonly addingComposter: boolean;
    readonly composterFormOpen: boolean;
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

/** The add buttons of the page's sidebar; absent when the day does not offer them. */
export type ActualStateControls = {
  readonly note: ReactNode;
  readonly composter: ReactNode;
};
