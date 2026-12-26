/*
 * How the rows of an area are laid out: where the rows fall across the area and where each
 * crop's plants fall along a row. Plants are counted here, before any point is built, so a
 * plan that does not fit or holds too many plants is refused cheaply. See docs/areas.md.
 */

import type { Message } from '@/shared/i18n/i18n';

import { minimumBorderCm } from './areaPlan';
import type { PatternRowArea } from './areaPlan';
import { MAX_AREA_ROWS, MAX_PLANTS_PER_BED } from './areaRows';
import { rowFitError, rowPositions, spread, spreadOf } from './balancedAreaLayout';
import type { RowPositions, Spread } from './balancedAreaLayout';
import { cropEntryName } from './cropSnapshot';
import type { RowFrame } from './geometry';
import { plantedRows } from './plantLimit';
import { patternComponents } from './rowPattern';
import type { RowComponent } from './rowPattern';

/** The plants of one crop along a row, and the stretch of the row that crop takes. */
export type Band = Spread & {
  readonly component: RowComponent;
  readonly rowStartCm: number;
  readonly rowEndCm: number;
};

/** The rows of an area with the stretch each crop takes along them. */
export type PatternRowLayout = {
  readonly frame: RowFrame;
  readonly rows: number;
  readonly rowPositionCm: (index: number) => number;
  /** The smallest gap between two neighbouring rows. */
  readonly rowStepCm: number;
  /** The plants each crop has room for along a row; `rowBand` says what a row holds. */
  readonly bands: readonly Band[];
  /** The band every crop shares when crops alternate along a row; null for the other patterns. */
  readonly inRowBand: Band | null;
  /** A band as one row holds it: with fewer plants, further apart, when the area has a maximum. */
  readonly rowBand: (band: Band, rowIndex: number) => Band;
  /** How many plants the rows hold across all crops. */
  readonly plantCount: number;
  /** Why the rows do not fit; null when they do. */
  readonly error: Message | null;
};

/** The gaps between neighbouring plants of one crop's rows, in cm. */
export type PlantGaps = { readonly smallestCm: number; readonly widestCm: number };

/** Lays out every row area of a plan, in order. The error says why the rows cannot be planted:
 * one does not fit, there are too many rows or plants, or no plant fits at all. */
export function layoutRowAreas(areas: readonly PatternRowArea[]): {
  layouts: readonly PatternRowLayout[];
  error: Message | null;
} {
  const layouts = areas.map((area) => layoutPatternRows(area));
  const fail = (error: Message) => ({ layouts: [], error });
  let plantCount = 0;
  for (const item of layouts) {
    if (item.error) return fail(item.error);
    if (item.rows > MAX_AREA_ROWS) return fail({ key: 'planting.validation.tooManyRows' });
    plantCount += item.plantCount;
    if (!Number.isSafeInteger(plantCount) || plantCount > MAX_PLANTS_PER_BED)
      return fail({ key: 'planting.validation.tooManyPlants' });
  }
  if (areas.length && !plantCount) return fail({ key: 'planting.validation.noRowPlants' });
  return { layouts, error: null };
}

/**
 * The gaps the plants of a crop really have along its rows; nothing while they cannot be laid out,
 * nor when crops take turns along a row, which has one gap for them all.
 */
export function plantGaps(area: PatternRowArea, componentId: string): PlantGaps | undefined {
  const layout = layoutRowAreas([area]).layouts.at(0);
  if (!layout || layout.inRowBand) return undefined;
  const index = layout.bands.findIndex(({ component }) => component.id === componentId);
  if (index < 0) return undefined;
  let gaps: PlantGaps | undefined;
  // With a maximum, rows of the same crop can differ by a plant.
  for (let row = index; row < layout.rows; row += layout.bands.length) {
    const { count, stepCm, widestStepCm } = layout.rowBand(layout.bands[index], row);
    if (count > 1)
      gaps = {
        smallestCm: Math.min(stepCm, gaps?.smallestCm ?? stepCm),
        widestCm: Math.max(widestStepCm, gaps?.widestCm ?? widestStepCm),
      };
  }
  return gaps;
}

// Spreads one crop over the planted stretch of a row; `row` is the whole row, clearances included.
function band(component: RowComponent, { planted, row }: RowPositions): Band {
  return { ...spread(component.plantSpacingCm, planted), component, rowStartCm: row.startCm, rowEndCm: row.endCm };
}

// The rows of one area and the plants each crop would have along them.
function layoutPatternRows(area: PatternRowArea): PatternRowLayout {
  const components = patternComponents(area.pattern),
    first = components[0];
  const clearances = { minimumClearanceCm: minimumBorderCm(area) };
  const positions = rowPositions({ ...area, ...clearances });
  const bands = components.map((component) => band(component, positions));
  const inRowBand =
    area.pattern.kind === 'in-row'
      ? band(
          { ...first, plantSpacingCm: Math.max(...components.map((component) => component.plantSpacingCm)) },
          positions,
        )
      : null;
  const { frame, rows } = positions;
  const error = patternFitError(area, positions, { bands, inRowBand });
  const planted = plantedRows(
    {
      rows,
      capacities: (inRowBand ? [inRowBand] : bands).map((item) => item.count),
      rowsChosen: area.rowCount !== null,
      minimumRows: area.pattern.kind === 'alternating' ? components.length : 1,
      minimumPerRow: inRowBand ? components.length : 1,
    },
    error ? undefined : area.maxPlants,
  );
  const { rowPositionCm, rowStepCm } =
    planted.rows === rows ? positions : rowPositions({ ...area, ...clearances, rowCount: planted.rows });
  return {
    frame,
    rows: planted.rows,
    rowPositionCm,
    rowStepCm,
    bands,
    inRowBand,
    rowBand: (item, rowIndex) => {
      const count = planted.plantsInRow(rowIndex);
      return count === item.count
        ? item
        : { ...item, ...spreadOf(count, item.component.plantSpacingCm, positions.planted) };
    },
    plantCount: planted.plantCount,
    error,
  };
}

// Why the rows do not fit their crops, or null when they do.
function patternFitError(
  area: PatternRowArea,
  positions: RowPositions,
  { bands, inRowBand }: Pick<PatternRowLayout, 'bands' | 'inRowBand'>,
): Message | null {
  const { rows } = positions,
    components = patternComponents(area.pattern);
  // One crop fits when its plants do; a mixed row when one grid position does, each crop's own
  // plants being the component check below.
  const plantsAlong = area.pattern.kind === 'single' ? bands[0].count : positions.maxColumns;
  const fitError = rowFitError({ ...area, cropName: cropEntryName(components[0].crop) }, positions, plantsAlong);
  const mixedError: Message | null =
    area.pattern.kind !== 'single' &&
    (!rows ||
      (inRowBand ? inRowBand.count < components.length : bands.some((band) => !band.count)) ||
      (area.pattern.kind === 'alternating' && rows < components.length))
      ? { key: 'planting.validation.componentFit' }
      : null;
  return fitError ?? mixedError;
}
