/*
 * What the garden hands the bed editor page: the garden around the bed, the workspace session it
 * runs in, the frame it sits in, and what it saves. See docs/areas.md, "Editor".
 */

import type { ReactNode } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { BedDetails, BedPlanSave } from '@/domain/layout/bed';
import type { GardenDimensions } from '@/domain/layout/garden';
import type { AdviceDraft } from '@/features/advice/types/gardenAdvice';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { AreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { DraftHistoryScope } from '@/features/layout-editor/garden/types/gardenSession';
import type { EditorContext } from '@/shared/navigation/address';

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
  getCurrent: () => SavedGarden;
  status: GardenSaveStatus;
  /** The garden changed elsewhere: every edit waits for Reload, while the camera still moves. */
  locked: boolean;
  /** Whether the garden may change now: not locked, and no workflow running. */
  canEdit: boolean;
  areaClipboard: AreaClipboard;
};

/** The workspace session the bed editor runs in: whether it is shown, busy, or opened for advice. */
export type BedPageSession = {
  /** Defaults to true. */
  active?: boolean;
  initialAdvice?: { areaId?: string; date: string };
  planning?: BedAdvicePlanning;
  draftHistory?: BedDraftHistory;
  /** Defaults to false. */
  workflowBusy?: boolean;
  workflowActions?: ReactNode;
  historyRevision?: string;
  /** Whether the garden shows a version from its history; defaults to false. */
  historyDraft?: boolean;
  /** Whether Back returns to the bed's recap on a phone. */
  returnToBedRecap?: boolean;
};

/** The frame around the editor: its header, messages, user, and what it reports to the workspace. */
export type BedPageFrame = {
  feedback: ReactNode;
  renderHeader: EditorHeaderRenderer;
  onEditorContextChange?: (context: EditorContext) => void;
  onValidityChange?: (valid: boolean) => void;
};

/** What the bed editor saves, and the ways out of it. */
export type BedPageActions = {
  onSaveDetails: (details: BedDetails) => string | null;
  /** Saves the plan; with a size, the bed takes that size in the same change (Undo across a resize). */
  onSavePlan: (plans: BedPlanSave, size?: GardenDimensions) => string | null;
  onPosition?: (position: { xCm: number; yCm: number }) => string | null;
  beforeLeaving: () => Promise<string | null>;
  onBack: () => void;
  onDelete: () => void;
  onCopy: () => void;
  copyMessage: string;
};
