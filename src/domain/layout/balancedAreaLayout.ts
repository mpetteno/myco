/*
 * Where the rows of an area lie and how plants spread along one, in cm on the 5 cm grid: the
 * rows centred at the chosen spacing, closer only to fit a chosen row count, inside the area's
 * clearances; the plants centred at their spacing over the planted stretch of a row. One crop is
 * one spread over the rows; a mixed pattern spreads each of its crops over the same rows
 * (`patternLayout.ts`). Plants are not saved, so a change here moves them in saved plans, and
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

/** Plants spread over a stretch: the first and the last, the step between them and how many. */
export type Spread = {
  readonly firstPlantCm: number;
  readonly lastPlantCm: number;
  readonly stepCm: number;
  readonly count: number;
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

/** The rows of an area, centred at the chosen spacing inside its clearances; closer only to fit a chosen count. */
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
  const rows = area.rowCount ?? Math.max(0, Math.floor(acrossSpanCm / targetRowStepCm) + 1);
  // Keep the chosen spacing until a border reaches the saved plant minimum.
  const rowSpanCm = rows > 1 ? Math.min((rows - 1) * targetRowStepCm, acrossSpanCm) : 0;
  const rowStartCm = acrossOriginCm + acrossNearCm + centredOffsetCm(acrossSpanCm - rowSpanCm);
  return {
    frame,
    rows,
    maxRows: Math.max(0, Math.floor(acrossSpanCm / GRID_SIZE_CM) + 1),
    maxColumns: Math.max(0, Math.floor(alongSpanCm / GRID_SIZE_CM) + 1),
    rowPositionCm: (index) =>
      rowStartCm + (rows > 1 ? Math.round((index * (rowSpanCm / GRID_SIZE_CM)) / (rows - 1)) * GRID_SIZE_CM : 0),
    rowStepCm: rows > 1 ? Math.floor(rowSpanCm / (rows - 1) / GRID_SIZE_CM) * GRID_SIZE_CM : targetRowStepCm,
    row: { startCm: alongOriginCm, endCm: alongOriginCm + alongSize },
    planted: { startCm: alongOriginCm + alongNearCm, lengthCm: alongSpanCm },
  };
}

/** Plants at a spacing, rounded up to the grid, over a stretch: as many as fit, centred. */
export function spread(spacingCm: number, { startCm: start, lengthCm }: Span): Spread {
  const step = ceilToGridCm(spacingCm),
    count = Math.max(0, Math.floor(lengthCm / step) + 1);
  const first = start + centredOffsetCm(lengthCm - (count - 1) * step);
  return { firstPlantCm: first, lastPlantCm: first + (count - 1) * step, stepCm: step, count };
}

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
    alongStartCm: plants.firstPlantCm,
    alongEndCm: plants.lastPlantCm,
    columns: plants.count,
    rows: positions.rows,
    rowPositionCm: positions.rowPositionCm,
    plantStepCm: plants.stepCm,
    rowStepCm: positions.rowStepCm,
    error: rowFitError(area, positions, plants.count),
  };
}
