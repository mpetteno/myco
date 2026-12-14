/*
 * Keyboard selection on a bed drawing: arrow keys step through the areas and wrap around, Enter
 * opens the selected area's controls, Escape clears the selection. A key pressed with a modifier,
 * or inside a control of the drawing, is left alone.
 */

import type { KeyboardEvent } from 'react';

export function handleAreaCanvasKey(
  event: KeyboardEvent<HTMLElement>,
  areas: readonly { id: string }[],
  selectedId: string | null,
  select: (id: string | null, options?: { activate?: boolean }) => void,
): void {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key.startsWith('Arrow') && areas.length) {
    event.preventDefault();
    const current = areas.findIndex((area) => area.id === selectedId);
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const index =
      current < 0 ? (direction === 1 ? 0 : areas.length - 1) : (current + direction + areas.length) % areas.length;
    select(areas[index].id, { activate: false });
  } else if (event.key === 'Enter' && selectedId && areas.some((area) => area.id === selectedId)) {
    event.preventDefault();
    select(selectedId, { activate: true });
  } else if (event.key === 'Escape') {
    event.preventDefault();
    select(null);
  }
}
