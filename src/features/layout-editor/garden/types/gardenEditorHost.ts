/* What the layout editor is opened with: how it saves, what its header shows, and the draft or record it edits. */

import type { ReactNode, Ref } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { DraftBedNames } from '@/features/layout-editor/garden/types/bedNames';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import type { DataError } from '@/shared/errors/dataError';

import type { EditorBridge } from './editorBridge';

// What both kinds of host give the editor: its header, its bridge, its save and whether a
// workflow holds it.
type EditorHostBase = {
  readonly renderHeader: EditorHeaderRenderer;
  readonly bridge: Ref<EditorBridge>;
  readonly save: (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>;
  readonly busy?: boolean;
};

/** A draft open in the editor: its settings and advice, and the bed to open. */
export type DraftEditorHost = EditorHostBase & {
  readonly kind: 'draft';
  readonly settings?: GardenSettingsOptions;
  /** How its beds are renamed, by what the recorded garden says, once it is read. */
  readonly bedNames: DraftBedNames;
  /** Hears the failure of the draft's save, or null once it saves again or the editor goes. */
  readonly onSaveError?: (failure: DataError | null) => void;
  readonly bedToOpen?: { readonly id: string };
  readonly phoneBedOrigin?: string;
  readonly onReturnToBedRecap?: () => void;
};

/** A record corrected in the editor: the bed it is limited to, its two actions, Reload, and its local changes. */
export type CorrectionEditorHost = EditorHostBase & {
  readonly kind: 'correction';
  readonly correctionBedId?: string;
  readonly primaryAction: ReactNode;
  readonly secondaryAction: ReactNode;
  readonly onReloadVersion: () => void;
  readonly hasLocalChanges: () => boolean;
};

/** What the layout editor is opened for. */
export type GardenEditorHost = DraftEditorHost | CorrectionEditorHost;
