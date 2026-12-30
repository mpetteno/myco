/*
 * The editor's keyboard shortcuts, listened for on the window: Ctrl or Cmd with Z, Shift+Z, C
 * and V, Ctrl+Y, and Backspace or Delete. A key is left alone while a field has it, a dialog is open or,
 * for copy, text is selected. Backspace and Delete act on the drawing only: with focus in an
 * element marked `data-editor-drawing`, or on no control (the page, or a heading the app
 * focused), never on a button or other control. An editor that is hidden or inactive must pass
 * `enabled: false`. See docs/planting.md, "Lay out the garden".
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
        // Ctrl+Y only: Cmd+Y opens History in Chrome and Safari on a Mac.
        else if (key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey) action = onRedo;
        else if (key === 'c' && !event.shiftKey && !window.getSelection()?.toString()) action = onCopy;
        else if (key === 'v' && !event.shiftKey) action = onPaste;
      } else if (!event.shiftKey && (key === 'backspace' || key === 'delete') && drawingHasFocus()) action = onRemove;
      if (!action) return;
      event.preventDefault();
      action();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onCopy, onPaste, onUndo, onRedo, onRemove]);
}

// Whether a removal key is meant for the drawing: focus is in it, or on no control (the page, or
// a heading the app moved focus to with tabindex -1).
function drawingHasFocus() {
  const focused = document.activeElement;
  return (
    !focused ||
    focused === document.body ||
    focused.matches('[tabindex="-1"]') ||
    !!focused.closest('[data-editor-drawing]')
  );
}
