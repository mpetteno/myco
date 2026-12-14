/*
 * What the garden editor reports to the workspace, and the saved-garden state it works with.
 * Kept apart from the editor model so the hooks that build the model can use them.
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { useGardenPersistence } from '@/features/gardens/hooks/useGardenPersistence';
import type { EditorContext } from '@/features/gardens/utils/workspaceSession';

/** What the editor reports to the screen that opened it. */
export type GardenEditorActions = {
  readonly onSaved: (garden: SavedGarden) => void;
  readonly onChooseGardens: () => void;
  readonly onReload: () => Promise<void>;
  readonly onDiscardChanges: () => void;
  readonly onEditorContextChange?: (context: EditorContext) => void;
  readonly onOpenCalendar?: () => void;
  readonly onDeleteGarden?: (current: SavedGarden) => Promise<void>;
};

/** The save queue of the editor. */
export type GardenPersistence = ReturnType<typeof useGardenPersistence>;
