/* What the layout editor is opened with: how it saves, what its header shows, and the draft or record it edits. */

import type { ReactNode } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { HistoryEditorOptions } from '@/features/actual-state/types/historyDraft';
import type { GardenAdviceSession } from '@/features/advice/types/gardenAdvice';
import type { DraftHistoryScope } from '@/features/drafts/hooks/draftHistory';
import type { GardenSettingsOptions } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/components/header/WorkspaceHeader';

export type GardenSession = HistoryEditorOptions & {
  correctingRecordedLayout?: boolean;
  save: (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>;
  onSaveError?: (message: string | null) => void;
  renderHeader?: EditorHeaderRenderer;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  onReloadVersion?: () => void;
  settings?: GardenSettingsOptions;
  isolated?: boolean;
  hasLocalChanges?: () => boolean;
  draftHistory?: {
    loadLayouts: () => void;
    render: (scope: DraftHistoryScope, onClose: () => void, onSelectArea?: (id: string | null) => void) => ReactNode;
  };
  busy?: boolean;
  historyRevision?: string;
  bedToOpen?: { id: string };
  phoneBedOrigin?: string;
  onReturnToBedRecap?: () => void;
  advice?: GardenAdviceSession;
};
