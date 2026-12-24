/* The garden editor's callbacks to its screen, and the model its controller hook hands to the parts it draws. */

import type { RefObject } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import type { CropColorMap } from '@/domain/layout/cropColors';
import type { AdviceDraft, AdviceRequester } from '@/features/advice/types/gardenAdvice';
import type { CameraHandle } from '@/features/canvas/utils/cameraHandle';
import type { AreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import type { BedPageHandle } from '@/features/layout-editor/bed/types/bedPage';
import type { GardenPanelActions } from '@/features/layout-editor/garden/components/GardenActions';
import type { GardenEditing } from '@/features/layout-editor/garden/hooks/GardenEditingContext';
import type { BedClipboard } from '@/features/layout-editor/garden/hooks/useBedClipboard';
import type { SettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import type {
  CorrectionEditorHost,
  DraftEditorHost,
  DraftHistoryScope,
  GardenEditorHost,
} from '@/features/layout-editor/garden/types/gardenEditorHost';
import type { GardenLayout, GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import type { GardenViewEvent, GardenViewState } from '@/features/layout-editor/garden/utils/gardenView';

import type { GardenPanel } from './gardenPanel';
import type { GardenScreenCallbacks } from './gardenScreenCallbacks';

/** What the editor is opened with. */
export type GardenEditorInput = {
  readonly host: GardenEditorHost;
  /** Whether the editor is the screen shown; defaults to true. */
  readonly active?: boolean;
  readonly garden: SavedGarden;
  readonly screenCallbacks: GardenScreenCallbacks;
};

/** The editor's actions that change the layout as well as the view, or read it to name the event. */
export type GardenViewActions = {
  /** Selects a bed or a composter; `openDetails`, as on the canvas, opens a composter's panel. */
  readonly select: (id: string | null, options?: { openDetails: boolean }) => void;
  readonly editBed: (id: string) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  /** Opens a panel, or closes it when it is the one open. */
  readonly togglePanel: (panel: GardenPanel) => void;
  readonly toggleHistory: () => void;
  readonly toggleResize: () => void;
  /** Closes the panels for a paste, then runs it. */
  readonly pasteWith: (paste: () => void) => void;
  readonly removeBed: (id: string) => void;
  /** Takes back the removal of the bed, the last change, and selects the bed. */
  readonly restoreBed: (id: string) => void;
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
  readonly addBedOpen: boolean;
};

/** Everything the garden editor's parts draw from. */
export type GardenEditorModel = GardenEditorInput & {
  readonly active: boolean;
  /** The draft open in the editor, when it is one. */
  readonly draft: DraftEditorHost | undefined;
  /** The record corrected in the editor, when it is one. */
  readonly correction: CorrectionEditorHost | undefined;
  readonly phoneLayout: boolean;
  readonly layout: GardenLayout;
  readonly persistence: GardenPersistence;
  readonly cropColors: CropColorMap;
  readonly view: GardenViewState;
  readonly send: (event: GardenViewEvent) => void;
  readonly camera: CameraHandle;
  readonly clipboard: BedClipboard;
  readonly areaClipboard: AreaClipboard;
  /** The save of the garden settings panel. */
  readonly settingsSave: SettingsSave;
  readonly settingsPending: boolean;
  /** Whether the garden changed elsewhere: every edit waits for Reload, while the camera still moves. */
  readonly locked: boolean;
  /** Whether the layout may change now: not locked, leaving, running a workflow or saving settings. */
  readonly canEdit: boolean;
  /** The handle the open bed page answers through: whether its plan is unsaved. */
  readonly bedPage: RefObject<BedPageHandle | null>;
  readonly correctionBedId: string | undefined;
  readonly selectedBed: Bed | undefined;
  readonly shownSelection: Bed | undefined;
  readonly selectedComposter: Composter | undefined;
  readonly editingBed: Bed | undefined;
  readonly summaryBed: Bed | undefined;
  readonly historyScope: DraftHistoryScope;
  /** The garden as last saved, with its place. */
  readonly savedGarden: () => SavedGarden;
  /** The advice planning the draft's bed and garden panels show, built once. */
  readonly advicePlanning: AdviceDraft | undefined;
  readonly flags: GardenEditorFlags;
  /** Whether the selected bed shows its resize handles. */
  readonly resizing: boolean;
  /** What the garden drawing may change, and what it reports. */
  readonly drawing: GardenEditing;
  /** What the More sheet does. */
  readonly moreActions: GardenPanelActions;
  /** The garden the advice reads, with its place, and who asks for it. */
  readonly adviceGarden: GardenDocument;
  readonly adviceRequester: AdviceRequester;
  readonly onGardenSettings: (() => void) | undefined;
  readonly viewActions: GardenViewActions;
  /** The element around the side panels, whose changed forms are asked about before a panel goes. */
  readonly sidebars: RefObject<HTMLDivElement | null>;
};
