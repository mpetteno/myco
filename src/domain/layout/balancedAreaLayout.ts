/*
 * Where the rows of an area lie and how plants spread along one, in cm on the 5 cm grid. The
 * outer rows and the plants at the ends of a row stand at the area's clearances, and the others
 * are spread evenly between them: as many as the chosen spacing allows, so gaps are never
 * smaller than it, or as many rows as were asked for. One crop is one spread over the rows; a
 * mixed pattern spreads each of its crops over the same rows (`patternLayout.ts`). Plants are not saved, so a change here moves them in saved plans, and
 * the database must count them the same way. See docs/planting.md, "Placement and overrides".
 */

import type { EntryName, Message } from '@/shared/i18n/i18n';

import type { RowDirection } from './areaRows';
import { GRID_SIZE_CM, ceilToGridCm, centredOffsetCm } from './garden';
import { rowFrame } from './geometry';
import type { RowFrame, RectCm } from './geometry';
import { clearancesOrMinimum } from './plantClearances';
import type { ClearanceSettings } from './plantClearances';

/** What laying out the rows of an area depends on, whatever grows in them. */
export type RowArea = RectCm &
  ClearanceSettings & {
    readonly rowDirection: RowDirection;
    /** How many rows to place, or null to place as many as the row spacing allows. */
    readonly rowCount: number | null;
    readonly rowSpacingCm: number;
  };

/** What laying out the rows of one crop depends on. */
export type RowLayoutArea = RowArea & {
  readonly plantSpacingCm: number;
  /** Named in the message when the rows do not fit. */
  readonly cropName: EntryName;
};

/** A stretch along a row, in cm on the bed. */
export type Stretch = { readonly startCm: number; readonly endCm: number };

/** A stretch along a row by where it starts and how long it is, in cm on the bed. */
export type Span = { readonly startCm: number; readonly lengthCm: number };

/** Where the rows of an area lie across it, and the stretch of a row its plants may take. */
export type RowPositions = {
  readonly frame: RowFrame;
  readonly rows: number;
  /** The most rows the area holds across its clearances, one to a grid step. */
  readonly maxRows: number;
  /** The most plants a row holds inside its clearances, one to a grid step. */
  readonly maxColumns: number;
  readonly rowPositionCm: (index: number) => number;
  readonly rowStepCm: number;
  /** The whole row, its clearances included. */
  readonly row: Stretch;
  /** The part of the row inside its clearances: the row's length less the two, as a draft's
   * clearances off the grid were always measured. */
  readonly planted: Span;
};

/** Plants spread over a stretch: how many, where each stands and the gaps between neighbours. */
export type Spread = Places & { readonly count: number };

// Places spread evenly over a stretch: where each is, and the smallest and the widest gap.
type Places = {
  readonly positionCm: (index: number) => number;
  readonly stepCm: number;
  readonly widestStepCm: number;
};

/** Where the rows of an area lie and how far apart its plants stand, in cm on the bed. */
export type RowLayout = {
  /** Whether the rows run along the width of the bed. */
  readonly alongWidth: boolean;
  readonly alongStartCm: number;
  readonly alongEndCm: number;
  /** Plants along one row. */
  readonly columns: number;
  readonly rows: number;
  readonly rowPositionCm: (index: number) => number;
  readonly plantStepCm: number;
  readonly rowStepCm: number;
  /** Why the rows do not fit; null when they do. */
  readonly error: Message | null;
};

/** The rows of an area, spread between its clearances: as many as asked for, or as the spacing allows. */
export function rowPositions(area: RowArea): RowPositions {
  const margins = clearancesOrMinimum(area);
  const frame = rowFrame(area);
  const { alongWidth, alongOriginCm, acrossOriginCm, alongSizeCm: alongSize, acrossSizeCm } = frame;
  const alongNearCm = alongWidth ? margins.left : margins.top,
    alongFarCm = alongWidth ? margins.right : margins.bottom;
  const acrossNearCm = alongWidth ? margins.top : margins.left,
    acrossFarCm = alongWidth ? margins.bottom : margins.right;
  const alongSpanCm = alongSize - alongNearCm - alongFarCm,
    acrossSpanCm = acrossSizeCm - acrossNearCm - acrossFarCm;
  const targetRowStepCm = ceilToGridCm(area.rowSpacingCm);
  const rows = area.rowCount ?? fitting(targetRowStepCm, acrossSpanCm);
  const across = evenly(rows, targetRowStepCm, { startCm: acrossOriginCm + acrossNearCm, lengthCm: acrossSpanCm });
  return {
    frame,
    rows,
    maxRows: Math.max(0, Math.floor(acrossSpanCm / GRID_SIZE_CM) + 1),
    maxColumns: Math.max(0, Math.floor(alongSpanCm / GRID_SIZE_CM) + 1),
    rowPositionCm: across.positionCm,
    rowStepCm: across.stepCm,
    row: { startCm: alongOriginCm, endCm: alongOriginCm + alongSize },
    planted: { startCm: alongOriginCm + alongNearCm, lengthCm: alongSpanCm },
  };
}

/** Plants at a spacing, rounded up to the grid, over a stretch: as many as fit, from one end to the other. */
export function spread(spacingCm: number, stretch: Span): Spread {
  const step = ceilToGridCm(spacingCm),
    count = fitting(step, stretch.lengthCm);
  return { ...evenly(count, step, stretch), count };
}

/** A given number of plants over a stretch, from one end to the other: no more than the spacing allows. */
export const spreadOf = (count: number, spacingCm: number, stretch: Span): Spread => ({
  ...evenly(count, ceilToGridCm(spacingCm), stretch),
  count,
});

/** Why the rows do not fit with the plants along one, named for the crop; null when they fit. */
export function rowFitError(
  area: Pick<RowLayoutArea, 'rowCount' | 'clearancesCm' | 'cropName'>,
  positions: RowPositions,
  plantsAlong: number,
): Message | null {
  const requested = area.rowCount;
  const fails =
    (requested !== null && (requested > positions.maxRows || plantsAlong < 1)) ||
    (area.clearancesCm !== undefined && (!positions.rows || !plantsAlong));
  if (!fails) return null;
  const rows: Message | '' =
    requested !== null ? { key: 'planting.validation.withRows', values: { count: requested } } : '';
  return { key: 'planting.validation.fit', values: { name: area.cropName, rows } };
}

/** The rows of one crop: its plants spread over each row. */
export function balancedAreaLayout(area: RowLayoutArea): RowLayout {
  const positions = rowPositions(area);
  const plants = spread(area.plantSpacingCm, positions.planted);
  return {
    alongWidth: positions.frame.alongWidth,
    alongStartCm: plants.positionCm(0),
    alongEndCm: plants.positionCm(plants.count - 1),
    columns: plants.count,
    rows: positions.rows,
    rowPositionCm: positions.rowPositionCm,
    plantStepCm: plants.stepCm,
    rowStepCm: positions.rowStepCm,
    error: rowFitError(area, positions, plants.count),
  };
}

// How many places a stretch holds, a step apart.
const fitting = (stepCm: number, lengthCm: number): number => Math.max(0, Math.floor(lengthCm / stepCm) + 1);

// The first place at the start of the stretch and the last at its end, with what the grid leaves over
// spread among the gaps. A place alone is in the middle, and `stepCm` is the gap it would have.
function evenly(count: number, stepCm: number, { startCm, lengthCm }: Span): Places {
  if (count <= 1) return { positionCm: () => startCm + centredOffsetCm(lengthCm), stepCm, widestStepCm: stepCm };
  const gridSteps = Math.floor(lengthCm / GRID_SIZE_CM),
    gaps = count - 1;
  return {
    positionCm: (index) => startCm + Math.round((index * gridSteps) / gaps) * GRID_SIZE_CM,
    stepCm: Math.floor(gridSteps / gaps) * GRID_SIZE_CM,
    widestStepCm: Math.ceil(gridSteps / gaps) * GRID_SIZE_CM,
  };
}
