/*
 * Where the rows of an area lie and how many plants fit along one, in cm on the 5 cm grid:
 * centred at the chosen spacing, closer only to fit a chosen row count. Plants are not saved,
 * so a change here moves them in saved plans, and the database must count them the same way.
 * See docs/planting.md, "Placement and overrides".
 */

import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import type { BedBounds } from './bed';
import { GRID_SIZE_CM, ceilToGridCm, centredOffsetCm } from './garden';
import { effectiveClearances } from './plantClearances';
import type { ClearanceArea } from './plantClearances';
import type { RowDirection } from './plantingPlan';

/** What laying out the rows of an area depends on. */
export type RowLayoutArea = BedBounds &
  ClearanceArea & {
    readonly rowDirection: RowDirection;
    /** How many rows to place, or null to place as many as the row spacing allows. */
    readonly rowCount: number | null;
    readonly rowSpacingCm: number;
    readonly plantSpacingCm: number;
    /** Named in the message when the rows do not fit. */
    readonly cropName: string;
  };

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

export function balancedAreaLayout(area: RowLayoutArea, t: Translator = english): RowLayout {
  const margins = effectiveClearances(area);
  const alongWidth = area.rowDirection === 'width';
  const plantStep = ceilToGridCm(area.plantSpacingCm),
    targetRowStep = ceilToGridCm(area.rowSpacingCm);
  const alongOrigin = alongWidth ? area.xCm : area.yCm,
    acrossOrigin = alongWidth ? area.yCm : area.xCm;
  const alongSize = alongWidth ? area.widthCm : area.lengthCm,
    acrossSize = alongWidth ? area.lengthCm : area.widthCm;
  const alongNear = alongWidth ? margins.left : margins.top,
    alongFar = alongWidth ? margins.right : margins.bottom;
  const acrossNear = alongWidth ? margins.top : margins.left,
    acrossFar = alongWidth ? margins.bottom : margins.right;
  const alongSpan = alongSize - alongNear - alongFar,
    acrossSpan = acrossSize - acrossNear - acrossFar;
  const columns = Math.max(0, Math.floor(alongSpan / plantStep) + 1);
  const maxRows = Math.max(0, Math.floor(acrossSpan / GRID_SIZE_CM) + 1);
  const requested = area.rowCount;
  const rows = requested ?? Math.max(0, Math.floor(acrossSpan / targetRowStep) + 1);
  // Keep the chosen spacing until a border reaches the saved plant minimum.
  const rowSpan = rows > 1 ? Math.min((rows - 1) * targetRowStep, acrossSpan) : 0;
  const rowStep = rows > 1 ? Math.floor(rowSpan / (rows - 1) / GRID_SIZE_CM) * GRID_SIZE_CM : targetRowStep;
  const rowStart = acrossOrigin + acrossNear + centredOffsetCm(acrossSpan - rowSpan);
  const rowPosition = (index: number) =>
    rowStart + (rows > 1 ? Math.round((index * (rowSpan / GRID_SIZE_CM)) / (rows - 1)) * GRID_SIZE_CM : 0);
  const alongStart = alongOrigin + alongNear + centredOffsetCm(alongSpan - (columns - 1) * plantStep);
  const alongEnd = alongStart + (columns - 1) * plantStep;
  const error =
    (requested !== null && (requested > maxRows || columns < 1)) ||
    (area.clearancesCm !== undefined && (!rows || !columns))
      ? t('planting.validation.fit', {
          name: area.cropName,
          rows: requested !== null ? t('planting.validation.withRows', { count: requested }) : '',
        })
      : null;
  return {
    alongWidth,
    alongStart,
    alongEnd,
    columns,
    rows,
    rowPosition,
    plantStep,
    rowStep,
    error,
  };
}
