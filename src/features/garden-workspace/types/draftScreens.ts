/*
 * What the drafts screens of the workspace read: the list of drafts, the open draft's editor,
 * the correction's editor and a phone's sheet of the open draft's actions. Like the screens of
 * types/workspaceScreens.ts they read up to four parts: where the navigation model stands, what
 * shows, their data and their commands. The workspace builds them (utils/draftScreens.ts).
 */

import type { RefObject } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { DraftListItem, GardenDraft } from '@/domain/activities/drafts';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { LayoutsRead, LoadedRecords } from '@/features/drafts/types/historyPanel';
import type { WorkspaceModel } from '@/features/garden-workspace/types/workspaceModel';
import type { ScreenShown } from '@/features/garden-workspace/types/workspaceScreens';
import type { DraftBedNames } from '@/features/layout-editor/garden/types/bedNames';
import type { EditorBridge } from '@/features/layout-editor/garden/types/editorBridge';
import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';
import type { GardenScreenCallbacks } from '@/features/layout-editor/garden/types/gardenScreenCallbacks';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import type { DataError } from '@/shared/errors/dataError';

/** What the list of drafts draws. */
export type DraftsData = {
  readonly draft: GardenDraft | undefined;
  readonly correction: WorkspaceModel['correction'];
  readonly drafts: readonly DraftListItem[];
  /** The list has answered, and the draft to open again has opened or said why not. */
  readonly loaded: boolean;
  /** Why the list could not be read, worded; empty when nothing is to be said. */
  readonly listError: string;
  /** The drafts this user may close. */
  readonly closableIds: ReadonlySet<string>;
  /** A change is being sent, or a dialog is open. */
  readonly pending: boolean;
  /** Why the draft the address named did not open: it is closed, or it is gone. */
  readonly unopenedDraft: 'closed' | 'gone' | undefined;
};

/** What the list of drafts does. */
export type DraftsCommands = {
  readonly retryList: () => void;
  readonly setClosed: (draft: DraftListItem, closed: boolean) => void;
  readonly choose: (id: string) => void;
  /** Starts a new draft, named in a dialog. */
  readonly newDraft: () => void;
};

/** Drafts: the list of drafts, or the open draft or a correction in the layout editor. */
export type DraftsScreen = {
  readonly model: WorkspaceModel;
  readonly shown: ScreenShown;
  readonly data: DraftsData;
  readonly commands: DraftsCommands;
};

/** What the open draft's editor draws. */
export type DraftEditorData = {
  readonly garden: SavedGarden;
  readonly today: string;
  /** The recorded layouts the history reads while the editor shows. */
  readonly layouts: LayoutsRead;
  /** The calendar's work, once it has loaded. */
  readonly work: LoadedRecords<CalendarEntry>;
  readonly seedbedEvents: readonly SeedbedEvent[] | undefined;
  readonly activities: readonly Activity[];
  /** A refresh is reading the work. */
  readonly refreshing: boolean;
  /** A change is being sent. */
  readonly busy: boolean;
  readonly recordsRevision: string;
  /** Counts the drafts opened: the editor starts again on each. */
  readonly editorRevision: number;
  /** How the beds are renamed, once the recorded garden has been read. */
  readonly bedNames: DraftBedNames | undefined;
  readonly bedToOpen: { id: string } | undefined;
  /** The phone bed the editor was opened from, to go back to its recap. */
  readonly phoneBedOrigin: string | undefined;
};

/** What the open draft's editor does. */
export type DraftEditorCommands = {
  readonly settings: GardenSettingsOptions;
  /** What the workspace reads the editor through. */
  readonly bridge: RefObject<EditorBridge | null>;
  readonly save: GardenEditorHost['save'];
  readonly onSaveError: (failure: DataError | null) => void;
  readonly returnToBedRecap: () => void;
  /** Opens the planner on an activity the advice names. */
  readonly planActivity: (key: string) => void;
  /** Reads the work again, and leaves the day as it is. */
  readonly refreshWork: () => void;
  readonly editorActions: GardenScreenCallbacks;
};

/** The open draft in the layout editor, with its history and the advice on its plan. */
export type DraftEditorScreen = {
  readonly shown: ScreenShown;
  readonly data: DraftEditorData;
  readonly commands: DraftEditorCommands;
};

/** What the correction's editor draws. */
export type CorrectionEditorData = {
  readonly garden: SavedGarden;
  /** A change is being sent. */
  readonly busy: boolean;
};

/** What the correction's editor does. */
export type CorrectionEditorCommands = {
  /** Leaves the correction, asking first when it has changes. */
  readonly cancel: () => void;
  /** Opens the dialog that saves the correction. */
  readonly review: () => void;
  readonly bridge: RefObject<EditorBridge | null>;
  readonly hasLocalChanges: () => boolean;
  readonly editorActions: GardenScreenCallbacks;
};

/** A record of the garden opened in the layout editor to correct it. */
export type CorrectionEditorScreen = {
  readonly model: WorkspaceModel;
  readonly shown: ScreenShown;
  readonly data: CorrectionEditorData;
  readonly commands: CorrectionEditorCommands;
};

/** On a phone: the actions on the open draft. */
export type DraftActionsScreen = {
  readonly data: {
    /** A change is being sent. */
    readonly busy: boolean;
    /** The drafts this user may close. */
    readonly closableIds: ReadonlySet<string>;
  };
  readonly commands: {
    readonly close: () => void;
    readonly duplicate: () => void;
    readonly begin: (kind: 'rename' | 'done' | 'remove') => void;
    readonly setClosed: (draft: DraftListItem, closed: boolean) => void;
  };
};
