/*
 * Picking plants in the position picker: the page shown, the one plant the Tab key stops at,
 * and the range. A press changes one plant. A Shift press, or the press after the first one of
 * Select a range, gives every plant from the one pressed before the same change.
 */

import { useState } from 'react';
import type { KeyboardEvent } from 'react';

import type { RowDirection } from '@/domain/layout/areaRows';
import { plantAtKey } from '@/features/planning/utils/pickerDrawing';
import type { PickerPoint } from '@/features/planning/utils/pickerDrawing';
import { rangeSelection } from '@/features/planning/utils/positionMarks';

const POSITIONS_PER_PAGE = 180;

const rangeSteps = ['first', 'last'] as const;

/** Which plant of a range is pressed next, or none when no range is being picked. */
export type RangeStep = (typeof rangeSteps)[number] | undefined;

type Picking = {
  readonly rowDirection: RowDirection;
  readonly points: readonly PickerPoint[];
  readonly selected: readonly string[];
  /** The positions that can be picked, in the order of the plan. */
  readonly selectable: readonly string[];
  /** Not given, the picker only shows the plants. */
  readonly onChange: ((positions: readonly string[]) => void) | undefined;
};

export type PositionPicking = {
  readonly page: number;
  readonly pages: number;
  readonly showPage: (page: number) => void;
  /** The plants of the page. */
  readonly shown: readonly PickerPoint[];
  readonly canPick: (id: string) => boolean;
  /** The plant the Tab key stops at: the last one focused, or the first of the page. */
  readonly tabStop: string | undefined;
  readonly onFocusPlant: (id: string) => void;
  /** Moves the focus with the arrows, Home and End. For the element around the plants. */
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  readonly rangeStep: RangeStep;
  readonly toggleRange: () => void;
  /** `extend` is a Shift press. */
  readonly pick: (id: string, extend: boolean) => void;
  /** Replaces the whole selection, and ends the range. */
  readonly replace: (positions: readonly string[]) => void;
};

/** The state of one position picker. */
export function usePositionPicking({ rowDirection, points, selected, selectable, onChange }: Picking): PositionPicking {
  const [page, setPage] = useState(0);
  const [focused, setFocused] = useState<string>();
  const [rangeStep, setRangeStep] = useState<RangeStep>();
  const [anchor, setAnchor] = useState<{ id: string; selecting: boolean }>();
  const pages = Math.ceil(points.length / POSITIONS_PER_PAGE);
  const currentPage = Math.min(page, Math.max(0, pages - 1));
  const shown = points.slice(currentPage * POSITIONS_PER_PAGE, (currentPage + 1) * POSITIONS_PER_PAGE);
  const editable = new Set(onChange ? selectable : []);
  const reachable = shown.filter((point) => editable.has(point.positionId));
  const stop = reachable.find((point) => point.positionId === focused) ?? reachable[0];

  function pick(id: string, extend: boolean) {
    if (rangeStep) setRangeStep(rangeStep === 'first' ? 'last' : undefined);
    // The first press of a range changes its own plant only, also with Shift held.
    const extending = rangeStep ? rangeStep === 'last' : extend;
    if (extending && anchor && editable.has(anchor.id)) {
      const range = { from: anchor.id, to: id, selecting: anchor.selecting };
      const next = rangeSelection(points, range, { selected, editable });
      if (next) {
        onChange?.(next);
        return;
      }
    }
    const selecting = !selected.includes(id);
    setAnchor({ id, selecting });
    onChange?.(selecting ? [...selected, id] : selected.filter((value) => value !== id));
  }

  return {
    page: currentPage,
    pages,
    showPage: (next) => setPage(next),
    shown,
    canPick: (id) => editable.has(id),
    tabStop: stop?.positionId,
    onFocusPlant: (id) => setFocused(id),
    onKeyDown: (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || !stop) return;
      const next = plantAtKey(reachable, stop, event.key, rowDirection);
      if (next === undefined) return;
      event.preventDefault();
      event.currentTarget.querySelector<HTMLElement>(`[data-position="${next}"]`)?.focus();
    },
    rangeStep,
    toggleRange: () => setRangeStep(rangeStep ? undefined : 'first'),
    pick,
    replace: (positions) => {
      setAnchor(undefined);
      setRangeStep(undefined);
      onChange?.(positions);
    },
  };
}
