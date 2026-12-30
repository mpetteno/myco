/*
 * Keyboard selection on a bed drawing: arrow keys step through the areas and wrap around, Enter
 * opens the selected area's controls, Escape clears the selection. A key pressed with a modifier,
 * or inside a control of the drawing, is left alone. Without areas, only Escape does something.
 */

import type { KeyboardEvent } from 'react';

import { arrowIndex } from '@/features/canvas/utils/arrowSelection';

export function selectAreaByKey(
  event: KeyboardEvent<HTMLElement>,
  areas: readonly { id: string }[],
  selectedId: string | null,
  select: (id: string | null, options?: { openDetails?: boolean }) => void,
): void {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key.startsWith('Arrow') && areas.length) {
    event.preventDefault();
    const current = areas.findIndex((area) => area.id === selectedId);
    select(areas[arrowIndex(event.key, current, areas.length)].id, { openDetails: false });
  } else if (event.key === 'Enter' && selectedId && areas.some((area) => area.id === selectedId)) {
    event.preventDefault();
    select(selectedId, { openDetails: true });
  } else if (event.key === 'Escape') {
    event.preventDefault();
    select(null);
  }
}
