/*
 * Delete or Backspace removes the selected bed. It listens on the window, so the caller must
 * disable it while another screen or panel owns the keyboard. A repeated key, a key with a
 * modifier and a key typed into a text field are ignored.
 */

import { useEffect } from 'react';

import { isTextEditingEvent } from '@/shared/keyboard/isTextEditingEvent';

export function useBedDeletion(selectedBedId: string | null, onDelete: (id: string) => void, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (!selectedBedId || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        isTextEditingEvent(event)
      )
        return;

      event.preventDefault();
      onDelete(selectedBedId);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedBedId, onDelete, enabled]);
}
