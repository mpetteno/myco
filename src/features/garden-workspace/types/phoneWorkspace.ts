/*
 * What the phone workspace shows and does: the garden it recaps, the state of its reads, the
 * work it lists, and the ways it hands off to the rest of the workspace.
 */

import type { ReactNode } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/notes';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { BedFocus, ShownState } from '@/features/actual-state/utils/shownState';
import type { SaveBedName } from '@/features/layout-editor/garden/types/bedNames';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';
import type { NotesGarden } from '@/features/notes/types/gardenNotes';
import type { GardenWorkspaceView } from '@/shared/navigation/address';

/** The tabs at the foot of the phone workspace. */
export type PhoneTab = 'recap' | 'activities' | 'notes';

/** The screen opened over the tabs: an activity or a bed. */
export type PhoneDetail = { readonly activityId: string } | { readonly bedId: string };

/** The notes opened over the tabs, on one target, to read or to add. */
export type PhoneNoteView = { readonly target: NoteTarget; readonly mode: PhoneNoteMode };

/** Whether the phone workspace is on screen, and whether its page is the active one. */
export type PhoneDisplay = { readonly visible: boolean; readonly active: boolean };

/** The garden the phone recaps, its settings and the places its notes may name. */
export type PhonePlace = {
  readonly garden: SavedGarden;
  readonly name: string;
  /** The date of the recorded state shown, when there is one. */
  readonly recordedDate?: string;
  readonly settings: GardenSettingsOptions;
  /** The garden the notes are kept in, and the places a note can be about. */
  readonly notes: NotesGarden;
};

/** Where the phone's reads and saves stand. */
export type PhoneStatus = {
  readonly recapLoading: boolean;
  readonly recapError: boolean;
  readonly workLoaded: boolean;
  readonly workError: boolean;
  readonly refreshing: boolean;
  readonly recordPending: boolean;
  readonly today: string;
};

/** The garden's work and records as the phone lists them. */
export type PhoneWork = {
  readonly entries: readonly CalendarEntry[];
  readonly seedbedEvents?: readonly SeedbedEvent[];
  readonly renderPlantStatistics?: (bedId?: string, areaId?: string) => ReactNode;
  readonly loadActivity: (entry: CalendarEntry) => Promise<ShownState>;
};

/** Where the phone hands off to the rest of the workspace. */
export type PhoneActions = {
  readonly onChooseGarden: () => void;
  readonly onDrafts: () => void;
  readonly onEditBed: (bed: BedFocus) => void;
  /** Absent until the garden as last recorded is read. */
  readonly onRenameBed?: SaveBedName;
  readonly onRefresh: () => void;
  readonly onMap: (view: GardenWorkspaceView, bedId?: string) => void;
  readonly onComposter: (id: string) => void;
  readonly onRecord: (shownState: ShownState) => void;
};

/** What every notes screen on the phone is opened with. */
export type PhoneNotesScope = {
  readonly garden: NotesGarden;
  readonly onChooseGardens: () => void;
};
