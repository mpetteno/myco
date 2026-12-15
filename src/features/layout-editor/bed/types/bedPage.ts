/*
 * What the garden hands the bed editor page: the garden around the bed, the workspace session it
 * runs in, the frame it sits in, and what it saves. See docs/areas.md, "Editor".
 */

import type { ReactNode } from 'react';

import type { DraftSource } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { BedDetails, BedPlans } from '@/domain/layout/bed';
import type { GardenDimensions } from '@/domain/layout/garden';
import type { GardenAdviceSession } from '@/features/advice/types/gardenAdvice';
import type { DraftHistoryScope } from '@/features/drafts/hooks/draftHistory';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/types/workspaceHeader';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { EditorContext } from '@/features/gardens/utils/workspaceSession';
import type { AreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import type { AppUser } from '@/shared/account/appUser';

/** The advice session whose work the bed editor can plan, and whether a plan is being saved. */
export type BedAdvicePlanning = { session: GardenAdviceSession; source?: DraftSource; saving: boolean };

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
  userId: string;
  getCurrent: () => SavedGarden;
  status: GardenSaveStatus;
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
  renderHeader?: EditorHeaderRenderer;
  user?: AppUser;
  onOpenCalendar?: () => void;
  onEditorContextChange?: (context: EditorContext) => void;
  onValidityChange?: (valid: boolean) => void;
};

/** What the bed editor saves, and the ways out of it. */
export type BedPageActions = {
  onSaveDetails: (details: BedDetails) => string | null;
  /** Saves the plan; with a size, the bed takes that size in the same change (Undo across a resize). */
  onSavePlan: (plans: BedPlans, size?: GardenDimensions) => string | null;
  onPosition?: (position: { xCm: number; yCm: number }) => string | null;
  beforeLeaving: () => Promise<string | null>;
  onBack: () => void;
  onDelete: () => void;
  onCopy: () => void;
  copyMessage: string;
};
