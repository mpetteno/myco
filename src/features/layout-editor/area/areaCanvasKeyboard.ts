import type { KeyboardEvent } from 'react';

export function handleAreaCanvasKey(
  event: KeyboardEvent<HTMLElement>,
  areas: readonly { id: string }[],
  selectedId: string | null,
  select: (id: string | null, activate?: boolean) => void,
): void {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key.startsWith('Arrow') && areas.length) {
    event.preventDefault();
    const current = areas.findIndex((area) => area.id === selectedId);
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const index =
      current < 0 ? (direction === 1 ? 0 : areas.length - 1) : (current + direction + areas.length) % areas.length;
    select(areas[index].id, false);
  } else if (event.key === 'Enter' && selectedId && areas.some((area) => area.id === selectedId)) {
    event.preventDefault();
    select(selectedId, true);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    select(null);
  }
}
