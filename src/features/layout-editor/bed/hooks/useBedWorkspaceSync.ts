/*
 * Keeps the workspace in step with the bed editor: whether the plan is saved, that the bed editor
 * is the one shown, and no resize handles once the editor is hidden. See docs/areas.md, "Editor".
 */

import { useEffect, useEffectEvent } from 'react';

import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedPageFrame } from '@/features/layout-editor/bed/types/bedPage';
import type { Destination } from '@/shared/navigation/workspaceNavigationContext';

/** The editor, whether it is shown, and what the workspace wants to hear. */
export type BedWorkspaceSyncOptions = {
  readonly editor: BedEditor;
  readonly active: boolean;
  /** Whether the history panel covers the editor. */
  readonly recapOpen: boolean;
  /** Where the workspace is, when it has navigation. */
  readonly destination: Destination | undefined;
  readonly frame: Pick<BedPageFrame, 'onValidityChange' | 'onEditorContextChange'>;
};

/**
 * Reports the plan valid while it is saved, and valid again on the way out; names the bed
 * editor while active; stops resizing when the editor is hidden, covered, or left.
 */
export function useBedWorkspaceSync({ editor, active, recapOpen, destination, frame }: BedWorkspaceSyncOptions): void {
  const { onValidityChange, onEditorContextChange } = frame;
  const stopResizing = useEffectEvent(() => editor.setResizing(false));
  useEffect(() => {
    onValidityChange?.(!editor.dirty);
  }, [editor.dirty, onValidityChange]);
  useEffect(() => () => onValidityChange?.(true), [onValidityChange]);
  useEffect(() => {
    if (active) onEditorContextChange?.('bed');
  }, [active, onEditorContextChange]);
  useEffect(() => {
    if (!active || recapOpen || (destination !== undefined && destination !== 'gardens')) stopResizing();
  }, [active, recapOpen, destination]);
}
