/*
 * The editor's keyboard shortcuts, listened for on the window: Ctrl or Cmd with Z, Shift+Z, Y, C
 * and V, and Backspace or Delete. A key is left alone while a field has it, a dialog is open or,
 * for copy, text is selected. An editor that is hidden or inactive must pass `enabled: false`.
 * See docs/planting.md, "Lay out the garden".
 */

import { useEffect } from 'react';

import { isTextEditingEvent } from './isTextEditingEvent';

type EditorShortcuts = {
  enabled?: boolean;
  onCopy?: () => void;
  onPaste?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onRemove?: () => void;
};

export function useEditorShortcuts({
  enabled = true,
  onCopy,
  onPaste,
  onUndo,
  onRedo,
  onRemove,
}: EditorShortcuts): void {
  useEffect(() => {
    if (!enabled) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        isTextEditingEvent(event) ||
        document.querySelector('dialog[open]')
      )
        return;
      const key = event.key.toLowerCase();
      let action: (() => void) | undefined;
      if (event.ctrlKey || event.metaKey) {
        if (key === 'z') action = event.shiftKey ? onRedo : onUndo;
        else if (key === 'y' && !event.shiftKey) action = onRedo;
        else if (key === 'c' && !event.shiftKey && !window.getSelection()?.toString()) action = onCopy;
        else if (key === 'v' && !event.shiftKey) action = onPaste;
      } else if (!event.shiftKey && (key === 'backspace' || key === 'delete')) action = onRemove;
      if (!action) return;
      event.preventDefault();
      action();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onCopy, onPaste, onUndo, onRedo, onRemove]);
}
