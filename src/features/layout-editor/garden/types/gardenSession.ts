/* What the layout editor is opened with: how it saves, what its header shows, and the draft or record it edits. */

import type { ReactNode } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { GardenAdviceSession } from '@/features/advice/types/gardenAdvice';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';

import type { HistoryEditorOptions } from './editorBridge';

/** What the history panel of a draft is opened on: the whole garden, a bed (and one of its areas) or the seedbed. */
export type DraftHistoryScope =
  | { kind: 'garden' }
  | { kind: 'bed'; bed: Bed; plan?: BedAreaPlan; areaId?: string }
  | { kind: 'seedbed' };

export type GardenSession = HistoryEditorOptions & {
  correctingRecordedLayout?: boolean;
  save: (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>;
  onSaveError?: (message: string | null) => void;
  renderHeader: EditorHeaderRenderer;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  onReloadVersion?: () => void;
  settings?: GardenSettingsOptions;
  hasLocalChanges?: () => boolean;
  draftHistory?: {
    render: (scope: DraftHistoryScope, onClose: () => void, onSelectArea?: (id: string | null) => void) => ReactNode;
  };
  busy?: boolean;
  historyRevision?: string;
  bedToOpen?: { id: string };
  phoneBedOrigin?: string;
  onReturnToBedRecap?: () => void;
  advice?: GardenAdviceSession;
};
