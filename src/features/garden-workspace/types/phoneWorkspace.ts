/*
 * What the phone workspace shows and does: the garden it recaps, the state of its reads, the
 * work it lists, and the ways it hands off to the rest of the workspace.
 */

import type { ReactNode } from 'react';

import type { WorkEntry } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { GardenSettingsOptions } from '@/features/garden-workspace/types/gardenSettings';
import type { GardenWorkspaceView } from '@/features/gardens/utils/workspaceSession';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';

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
  readonly targets: readonly NoteTarget[];
  readonly locationsUnavailable: boolean;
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
  readonly entries: readonly WorkEntry[];
  readonly seedbedEvents?: readonly SeedbedEvent[];
  readonly plantStatistics?: (bedId?: string, areaId?: string) => ReactNode;
  /** Grows when a note changes elsewhere, so open note lists read again. */
  readonly externalNoteRevision: number;
  readonly loadActivity: (entry: WorkEntry) => Promise<GardenInspection>;
};

/** Where the phone hands off to the rest of the workspace. */
export type PhoneActions = {
  readonly onChooseGarden: () => void;
  readonly onDrafts: () => void;
  readonly onEditBed: (bed: BedFocus) => void;
  readonly onCalendar: () => void;
  readonly onRefresh: () => void;
  readonly onMap: (view: GardenWorkspaceView, bedId?: string) => void;
  readonly onComposter: (id: string) => void;
  readonly onRecord: (inspection: GardenInspection) => void;
};

/** What every notes screen on the phone is opened with. */
export type PhoneNotesScope = {
  readonly gardenId: string;
  readonly gardenName: string;
  readonly targets: readonly NoteTarget[];
  readonly phone: true;
  readonly locationsUnavailable: boolean;
  readonly onRetryLocations: () => void;
  readonly onChooseGardens: () => void;
};
