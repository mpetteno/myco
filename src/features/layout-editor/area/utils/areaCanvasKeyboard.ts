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
  select: (id: string | null, options?: { openDetails?: boolean }) => void,
): void {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key.startsWith('Arrow') && areas.length) {
    event.preventDefault();
    const current = areas.findIndex((area) => area.id === selectedId);
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    select(areas[nextIndex(current, direction, areas.length)].id, { openDetails: false });
  } else if (event.key === 'Enter' && selectedId && areas.some((area) => area.id === selectedId)) {
    event.preventDefault();
    select(selectedId, { openDetails: true });
  } else if (event.key === 'Escape') {
    event.preventDefault();
    select(null);
  }
}

// The area an arrow key moves to: from no selection, the first or the last; otherwise the next one, wrapping.
function nextIndex(current: number, direction: number, count: number): number {
  if (current >= 0) return (current + direction + count) % count;
  return direction === 1 ? 0 : count - 1;
}
