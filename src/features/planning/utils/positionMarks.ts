/*
 * How a transplant position looks in the picker: one mark, colour and legend label per state.
 * A position takes the first state that applies, in the order of positionState.
 */

import type { TranslationKey } from '@/shared/i18n/i18n';

export const positionMarks = {
  available: { style: 'border-stone-500 bg-white dark:bg-stone-950', mark: '○', label: 'planning.positionsAvailable' },
  selected: { style: 'border-green-800 bg-green-700 text-white', mark: '✓', label: 'planning.positionsSelected' },
  scheduled: { style: 'border-sky-800 bg-sky-700 text-white', mark: '◷', label: 'planning.positionsScheduled' },
  assigned: {
    style: 'border-sky-700 bg-sky-100 text-sky-900 dark:border-sky-400',
    mark: '◐',
    label: 'planning.positionsAssigned',
  },
  planted: { style: 'border-amber-900 bg-amber-800 text-white', mark: '●', label: 'planning.positionsPlanted' },
  other: {
    style: 'border-stone-300 bg-stone-200 dark:border-stone-700 dark:bg-stone-800',
    mark: '·',
    label: 'planning.positionsOther',
  },
} as const satisfies Record<string, { style: string; mark: string; label: TranslationKey }>;

export type PositionState = keyof typeof positionMarks;

/** The sets of positions that give a position its state. */
export type PositionSets = {
  readonly planted: ReadonlySet<string>;
  readonly scheduled: ReadonlySet<string>;
  readonly assigned: ReadonlySet<string>;
  readonly selected: ReadonlySet<string>;
};

/** A position's state: planted, then scheduled, assigned to another batch, selected, free to pick, or other. */
export function positionState(id: string, sets: PositionSets, canSelect: boolean): PositionState {
  if (sets.planted.has(id)) return 'planted';
  if (sets.scheduled.has(id)) return 'scheduled';
  if (sets.assigned.has(id)) return 'assigned';
  if (sets.selected.has(id)) return 'selected';
  return canSelect ? 'available' : 'other';
}

/**
 * The selection after a shift-click from `from` to `to`: every editable position between them, in
 * plan order, is added or removed. Undefined when either end is not in the plan.
 */
export function rangeSelection(
  points: readonly { readonly positionId: string }[],
  range: { readonly from: string; readonly to: string; readonly selecting: boolean },
  { selected, editable }: { readonly selected: readonly string[]; readonly editable: ReadonlySet<string> },
): string[] | undefined {
  const start = points.findIndex((point) => point.positionId === range.from);
  const end = points.findIndex((point) => point.positionId === range.to);
  if (start < 0 || end < 0) return undefined;
  const next = new Set(selected);
  for (const point of points.slice(Math.min(start, end), Math.max(start, end) + 1)) {
    if (!editable.has(point.positionId)) continue;
    if (range.selecting) next.add(point.positionId);
    else next.delete(point.positionId);
  }
  return [...next];
}
