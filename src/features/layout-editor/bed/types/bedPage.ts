/*
 * What the garden hands the bed editor page: the garden around the bed, the editor host it
 * runs in, the frame it sits in, and what it saves. See docs/areas.md, "Editor".
 */

import type { ReactNode, Ref } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { Bed, BedDetails, BedPlanSave } from '@/domain/layout/bed';
import type { SizeCm } from '@/domain/layout/garden';
import type { AdviceDraft } from '@/features/advice/types/gardenAdvice';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { AreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import type { BedNaming } from '@/features/layout-editor/garden/types/bedNames';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { DraftHistoryScope } from '@/features/layout-editor/garden/types/gardenEditorHost';
import type { DataError } from '@/shared/errors/dataError';
import type { Message } from '@/shared/i18n/i18n';

/** The advice session whose work the bed editor can plan, and whether a plan is being saved. */
export type BedAdvicePlanning = AdviceDraft;

/** The panel listing earlier versions of the bed, when the garden has one. */
export type BedDraftHistory = {
  open: boolean;
  render: (scope: DraftHistoryScope, onSelectArea: (id: string | null) => void) => ReactNode;
  onToggle: () => void;
  onClose: () => void;
};

/** The garden around the bed: whose it is, its saved state, and the areas copied in it. */
export type BedPageGarden = {
  gardenId: string;
  lastSavedGarden: () => SavedGarden;
  status: GardenSaveStatus;
  /** The garden changed elsewhere: every edit waits for Reload, while the camera still moves. */
  locked: boolean;
  /** Whether the garden may change now: not locked, and no workflow running. */
  canEdit: boolean;
  areaClipboard: AreaClipboard;
};

/** The host the bed editor runs in: whether it is shown, busy, or opened for advice. */
export type BedPageHost = {
  /** Defaults to true. */
  active?: boolean;
  adviceOrigin?: { areaId?: string; date: string };
  planning?: BedAdvicePlanning;
  draftHistory?: BedDraftHistory;
  /** Defaults to false. */
  workflowBusy?: boolean;
  workflowActions?: ReactNode;
  recordsRevision?: string;
  /** Whether the garden shows a version from its history; defaults to false. */
  correctingRecord?: boolean;
  /** Whether Back returns to the bed's recap on a phone. */
  returnToBedRecap?: boolean;
};

/** What the garden asks the open bed editor when it needs to know. */
export type BedPageHandle = {
  /** Whether the plan shown is one the garden has not taken: it does not fit, or was refused. */
  readonly unsaved: () => boolean;
};

/** The frame around the editor: its header, its messages, and the handle the garden asks through. */
export type BedPageFrame = {
  feedback: ReactNode;
  renderHeader: EditorHeaderRenderer;
  handle?: Ref<BedPageHandle>;
};

/** What the bed editor saves, and the ways out of it. */
export type BedPageActions = {
  onSaveDetails: (details: BedDetails) => Message | null;
  /** Given for a recorded bed of a draft, whose new name goes everywhere and not with its size. */
  renaming?: BedNaming;
  /** Saves the plan; with a size, the bed takes that size in the same change (Undo across a resize). */
  onSavePlan: (plans: BedPlanSave, size?: SizeCm) => Message | null;
  onPosition?: (position: { xCm: number; yCm: number }) => Message | null;
  beforeLeaving: () => Promise<DataError | null>;
  onBack: () => void;
  onDelete: () => void;
  onCopy: () => void;
  copyMessage: string;
};

/** Everything the garden hands the bed editor page. */
export type BedPageInput = {
  bed: Bed;
  garden: BedPageGarden;
  host: BedPageHost;
  frame: BedPageFrame;
  actions: BedPageActions;
};
