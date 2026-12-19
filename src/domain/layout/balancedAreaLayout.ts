/*
 * Where the rows of an area lie and how plants spread along one, in cm on the 5 cm grid: the
 * rows centred at the chosen spacing, closer only to fit a chosen row count, inside the area's
 * clearances; the plants centred at their spacing over the planted stretch of a row. One crop is
 * one spread over the rows; a mixed pattern spreads each of its crops over the same rows
 * (`patternLayout.ts`). Plants are not saved, so a change here moves them in saved plans, and
 * the database must count them the same way. See docs/planting.md, "Placement and overrides".
 */

import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import type { BedBounds } from './bed';
import { GRID_SIZE_CM, ceilToGridCm, centredOffsetCm } from './garden';
import { rowFrame } from './geometry';
import type { RowFrame } from './geometry';
import { effectiveClearances } from './plantClearances';
import type { ClearanceArea } from './plantClearances';
import type { RowDirection } from './plantingPlan';

/** What laying out the rows of an area depends on, whatever grows in them. */
export type RowArea = BedBounds &
  ClearanceArea & {
    readonly rowDirection: RowDirection;
    /** How many rows to place, or null to place as many as the row spacing allows. */
    readonly rowCount: number | null;
    readonly rowSpacingCm: number;
  };

/** What laying out the rows of one crop depends on. */
export type RowLayoutArea = RowArea & {
  readonly plantSpacingCm: number;
  /** Named in the message when the rows do not fit. */
  readonly cropName: string;
};

/** A stretch along a row, in cm on the bed. */
export type Stretch = { readonly start: number; readonly end: number };

/** A stretch along a row by where it starts and how long it is, in cm on the bed. */
export type Span = { readonly start: number; readonly lengthCm: number };

/** Where the rows of an area lie across it, and the stretch of a row its plants may take. */
export type RowPositions = {
  readonly frame: RowFrame;
  readonly rows: number;
  /** The most rows the area holds across its clearances, one to a grid step. */
  readonly maxRows: number;
  /** The most plants a row holds inside its clearances, one to a grid step. */
  readonly maxColumns: number;
  readonly rowPosition: (index: number) => number;
  readonly rowStep: number;
  /** The whole row, its clearances included. */
  readonly row: Stretch;
  /** The part of the row inside its clearances: the row's length less the two, as a draft's
   * clearances off the grid were always measured. */
  readonly planted: Span;
};

/** Plants spread over a stretch: the first and the last, the step between them and how many. */
export type Spread = { readonly start: number; readonly end: number; readonly step: number; readonly count: number };

/** Where the rows of an area lie and how far apart its plants stand, in cm on the bed. */
export type RowLayout = {
  /** Whether the rows run along the width of the bed. */
  readonly alongWidth: boolean;
  readonly alongStart: number;
  readonly alongEnd: number;
  /** Plants along one row. */
  readonly columns: number;
  readonly rows: number;
  readonly rowPosition: (index: number) => number;
  readonly plantStep: number;
  readonly rowStep: number;
  /** Why the rows do not fit, in the reader's language; null when they do. */
  readonly error: string | null;
};

/** The rows of an area, centred at the chosen spacing inside its clearances; closer only to fit a chosen count. */
export function rowPositions(area: RowArea): RowPositions {
  const margins = effectiveClearances(area);
  const frame = rowFrame(area);
  const { alongWidth, alongOrigin, acrossOrigin, alongSize, acrossSize } = frame;
  const alongNear = alongWidth ? margins.left : margins.top,
    alongFar = alongWidth ? margins.right : margins.bottom;
  const acrossNear = alongWidth ? margins.top : margins.left,
    acrossFar = alongWidth ? margins.bottom : margins.right;
  const alongSpan = alongSize - alongNear - alongFar,
    acrossSpan = acrossSize - acrossNear - acrossFar;
  const targetRowStep = ceilToGridCm(area.rowSpacingCm);
  const rows = area.rowCount ?? Math.max(0, Math.floor(acrossSpan / targetRowStep) + 1);
  // Keep the chosen spacing until a border reaches the saved plant minimum.
  const rowSpan = rows > 1 ? Math.min((rows - 1) * targetRowStep, acrossSpan) : 0;
  const rowStart = acrossOrigin + acrossNear + centredOffsetCm(acrossSpan - rowSpan);
  return {
    frame,
    rows,
    maxRows: Math.max(0, Math.floor(acrossSpan / GRID_SIZE_CM) + 1),
    maxColumns: Math.max(0, Math.floor(alongSpan / GRID_SIZE_CM) + 1),
    rowPosition: (index) =>
      rowStart + (rows > 1 ? Math.round((index * (rowSpan / GRID_SIZE_CM)) / (rows - 1)) * GRID_SIZE_CM : 0),
    rowStep: rows > 1 ? Math.floor(rowSpan / (rows - 1) / GRID_SIZE_CM) * GRID_SIZE_CM : targetRowStep,
    row: { start: alongOrigin, end: alongOrigin + alongSize },
    planted: { start: alongOrigin + alongNear, lengthCm: alongSpan },
  };
}

/** Plants at a spacing, rounded up to the grid, over a stretch: as many as fit, centred. */
export function spread(spacingCm: number, { start, lengthCm }: Span): Spread {
  const step = ceilToGridCm(spacingCm),
    count = Math.max(0, Math.floor(lengthCm / step) + 1);
  const first = start + centredOffsetCm(lengthCm - (count - 1) * step);
  return { start: first, end: first + (count - 1) * step, step, count };
}

/** Why the rows do not fit with the plants along one, named for the crop; null when they fit. */
export function rowFitError(
  area: Pick<RowLayoutArea, 'rowCount' | 'clearancesCm' | 'cropName'>,
  positions: RowPositions,
  plantsAlong: number,
  t: Translator,
): string | null {
  const requested = area.rowCount;
  const fails =
    (requested !== null && (requested > positions.maxRows || plantsAlong < 1)) ||
    (area.clearancesCm !== undefined && (!positions.rows || !plantsAlong));
  return fails
    ? t('planting.validation.fit', {
        name: area.cropName,
        rows: requested !== null ? t('planting.validation.withRows', { count: requested }) : '',
      })
    : null;
}

/** The rows of one crop: its plants spread over each row. */
export function balancedAreaLayout(area: RowLayoutArea, t: Translator = english): RowLayout {
  const positions = rowPositions(area);
  const plants = spread(area.plantSpacingCm, positions.planted);
  return {
    alongWidth: positions.frame.alongWidth,
    alongStart: plants.start,
    alongEnd: plants.end,
    columns: plants.count,
    rows: positions.rows,
    rowPosition: positions.rowPosition,
    plantStep: plants.step,
    rowStep: positions.rowStep,
    error: rowFitError(area, positions, plants.count, t),
  };
}
