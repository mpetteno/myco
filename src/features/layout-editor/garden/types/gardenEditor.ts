/* The garden editor's callbacks to its screen, and the model its controller hook hands to the parts it draws. */

import type { Dispatch, SetStateAction } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import type { CropColorMap } from '@/domain/layout/cropColors';
import type { CropIdeasSelection } from '@/features/advice/types/gardenAdvice';
import type { DraftHistoryScope } from '@/features/drafts/hooks/draftHistory';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/types/workspaceHeader';
import type { AreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import type { BedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import type { GardenCanvasState } from '@/features/layout-editor/garden/hooks/useGardenCanvasState';
import type { GardenLayout } from '@/features/layout-editor/garden/hooks/useGardenLayout';
import type { GardenLeave } from '@/features/layout-editor/garden/hooks/useGardenLeave';
import type { GardenView } from '@/features/layout-editor/garden/hooks/useGardenView';
import type { LocationEditor } from '@/features/layout-editor/garden/hooks/useLocationEditor';
import type { AppUser } from '@/shared/account/appUser';

import type { GardenEditorActions, GardenPersistence } from './gardenEditorActions';
import type { GardenPanel } from './gardenPanel';
import type { GardenSession } from './gardenSession';

/** What the editor was opened with. */
export type GardenEditorInput = {
  readonly session: GardenSession;
  readonly active: boolean;
  readonly renderHeader?: EditorHeaderRenderer;
  readonly user: AppUser;
  readonly garden: SavedGarden;
  readonly pickerOpen: boolean;
  readonly actions: GardenEditorActions;
};

/** The draft and garden the advice panel plans from, once the garden is saved. */
export type AdviceSource = {
  readonly draftId: string;
  readonly title: string;
  readonly version: number;
  readonly garden: SavedGarden;
};

/** The selection, panel and bed changes the editor's controls make. */
export type GardenViewActions = {
  readonly selectBed: (id: string | null) => void;
  readonly selectObject: (id: string | null, options: { activate: boolean }) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly removeBed: (id: string) => void;
  readonly showBed: (id: string, advice?: { areaId?: string; date: string }) => void;
  readonly editBed: (id: string) => void;
  readonly openPanel: (next: GardenPanel) => void;
  readonly toggleBedResize: () => void;
  readonly toggleHistory: () => void;
};

/** What is open and what may be done, worked out from the state on each render. */
export type GardenEditorFlags = {
  readonly canEditComposters: boolean;
  readonly addComposterOpen: boolean;
  readonly bedActionsInSidebar: boolean;
  readonly showMore: boolean;
  readonly summaryOpen: boolean;
  readonly settingsOpen: boolean;
  readonly adviceOpen: boolean;
  readonly addOpen: boolean;
};

/** Everything the garden editor's parts draw from. */
export type GardenEditorModel = GardenEditorInput & {
  readonly phone: boolean;
  readonly layout: GardenLayout;
  readonly persistence: GardenPersistence;
  readonly cropColors: CropColorMap;
  readonly view: GardenView;
  readonly canvas: GardenCanvasState;
  readonly location: LocationEditor;
  readonly leave: GardenLeave;
  readonly clipboard: BedClipboard;
  readonly areaClipboard: AreaClipboard;
  readonly settingsPending: boolean;
  /** Whether the garden changed elsewhere: every edit waits for Reload, while the camera still moves. */
  readonly locked: boolean;
  /** Whether the layout may change now: not locked, leaving, running a workflow or saving settings. */
  readonly canEdit: boolean;
  readonly setSettingsPending: Dispatch<SetStateAction<boolean>>;
  readonly adviceSelection: CropIdeasSelection | undefined;
  readonly setAdviceSelection: Dispatch<SetStateAction<CropIdeasSelection | undefined>>;
  readonly onBedValidityChange: (valid: boolean) => void;
  readonly scopeBed: string | undefined;
  readonly shownSelection: Bed | undefined;
  readonly selectedComposter: Composter | undefined;
  readonly editingBed: Bed | undefined;
  readonly bedRecap: Bed | undefined;
  readonly historyScope: DraftHistoryScope;
  readonly adviceSource: AdviceSource | undefined;
  readonly flags: GardenEditorFlags;
  readonly onGardenSettings: (() => void) | undefined;
  readonly handlers: GardenViewActions;
};
