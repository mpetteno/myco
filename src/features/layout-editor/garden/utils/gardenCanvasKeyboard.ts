/*
 * Keys on the garden drawing: the arrows step through the beds and composters and wrap around,
 * Enter opens the selected one, Escape clears the selection, and Alt with an arrow moves the
 * selected bed one grid step. A key pressed with another modifier, or inside a control of the
 * drawing, is left alone.
 */

import type { KeyboardEvent } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { arrowIndex } from '@/features/canvas/utils/arrowSelection';
import type { GardenEditing } from '@/features/layout-editor/garden/hooks/GardenEditingContext';

/** Selects a bed or a composter of the garden, or nothing; `openDetails` opens what it has to show. */
export type SelectGardenObject = (id: string | null, options: { openDetails: boolean }) => void;

/** What a key on the garden drawing acts on. */
export type GardenKeyScope = {
  obstacles: readonly { id: string }[];
  selectedId: string | null;
  composter: Composter | undefined;
  openable: Bed | undefined;
  onSelect: SelectGardenObject;
  /** What Enter opens a bed with, and what Alt and an arrow move one with. */
  handlers: Pick<GardenEditing, 'onEditBed' | 'onMoveBed'>;
  /** The selected bed, when Alt and an arrow may move it, and how: the view may be turned a quarter. */
  movable: Bed | undefined;
  turned: boolean;
};

const arrowKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

// One grid step on the screen for each arrow, across and down.
const arrowSteps: Record<string, readonly [number, number]> = {
  ArrowLeft: [-GRID_SIZE_CM, 0],
  ArrowRight: [GRID_SIZE_CM, 0],
  ArrowUp: [0, -GRID_SIZE_CM],
  ArrowDown: [0, GRID_SIZE_CM],
};

/** Does what a key pressed on the garden drawing asks for. */
export function handleGardenKey(event: KeyboardEvent<HTMLDivElement>, scope: GardenKeyScope): void {
  if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.altKey) {
    moveBedByKey(event, scope);
    return;
  }
  const { obstacles, selectedId, composter, openable, onSelect } = scope;
  if (arrowKeys.includes(event.key) && obstacles.length) {
    event.preventDefault();
    const current = obstacles.findIndex((item) => item.id === selectedId);
    onSelect(obstacles[arrowIndex(event.key, current, obstacles.length)].id, { openDetails: true });
  } else if (event.key === 'Escape') {
    event.preventDefault();
    onSelect(null, { openDetails: true });
  } else if (event.key === 'Enter' && composter) {
    event.preventDefault();
    onSelect(composter.id, { openDetails: true });
  } else if (event.key === 'Enter' && openable) {
    event.preventDefault();
    scope.handlers.onEditBed?.(openable.id);
  }
}

// Alt and an arrow move the selected bed one grid step the arrow's way on the screen. Where the bed
// may go is the garden's rule, as for a drag: a bed against a border or a neighbour stays.
function moveBedByKey(event: KeyboardEvent<HTMLDivElement>, { movable, turned, handlers }: GardenKeyScope) {
  const step = arrowSteps[event.key];
  const { onMoveBed } = handlers;
  if (!step || !movable || !onMoveBed) return;
  event.preventDefault();
  const [across, down] = step;
  // In a view turned a quarter, the garden's length runs to the left and its width down.
  onMoveBed(movable.id, {
    xCm: movable.xCm + (turned ? down : across),
    yCm: movable.yCm + (turned ? -across : down),
  });
}
