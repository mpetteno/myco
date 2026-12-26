/*
 * How the rows of an area are laid out: where the rows fall across the area and where each
 * crop's plants fall along a row. Plants are counted here, before any point is built, so a
 * plan that does not fit or holds too many plants is refused cheaply. See docs/areas.md.
 */

import type { Message } from '@/shared/i18n/i18n';

import { minimumBorderCm } from './areaPlan';
import type { PatternRowArea } from './areaPlan';
import { MAX_AREA_ROWS, MAX_PLANTS_PER_BED } from './areaRows';
import { rowFitError, rowPositions, spread } from './balancedAreaLayout';
import type { RowPositions, Spread } from './balancedAreaLayout';
import { cropEntryName } from './cropSnapshot';
import type { RowFrame } from './geometry';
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
  readonly bands: readonly Band[];
  /** The band every crop shares when crops alternate along a row; null for the other patterns. */
  readonly inRowBand: Band | null;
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
  const band = layout.bands.find(({ component }) => component.id === componentId);
  return band && band.count > 1 ? { smallestCm: band.stepCm, widestCm: band.widestStepCm } : undefined;
}

// Spreads one crop over the planted stretch of a row; `row` is the whole row, clearances included.
function band(component: RowComponent, { planted, row }: RowPositions): Band {
  return { ...spread(component.plantSpacingCm, planted), component, rowStartCm: row.startCm, rowEndCm: row.endCm };
}

// How many plants the rows hold: alternating rows give each crop every few rows only.
function rowPlantCount(
  rowCount: number,
  bands: readonly Band[],
  inRowBand: Band | null,
  kind: PatternRowArea['pattern']['kind'],
): number {
  if (inRowBand) return rowCount * inRowBand.count;
  if (kind === 'alternating')
    return bands.reduce(
      (sum, band, index) => sum + Math.max(0, Math.floor((rowCount - 1 - index) / bands.length) + 1) * band.count,
      0,
    );
  return rowCount * bands.reduce((sum, band) => sum + band.count, 0);
}

// The rows of one area and the plants each crop would have along them.
function layoutPatternRows(area: PatternRowArea): PatternRowLayout {
  const components = patternComponents(area.pattern),
    first = components[0];
  const positions = rowPositions({ ...area, minimumClearanceCm: minimumBorderCm(area) });
  const bands = components.map((component) => band(component, positions));
  const inRowBand =
    area.pattern.kind === 'in-row'
      ? band(
          { ...first, plantSpacingCm: Math.max(...components.map((component) => component.plantSpacingCm)) },
          positions,
        )
      : null;
  const { frame, rows, rowPositionCm } = positions;
  // One crop fits when its plants do; a mixed row when one grid position does, each crop's own
  // plants being the component check below.
  const plantsAlong = area.pattern.kind === 'single' ? bands[0].count : positions.maxColumns;
  const fitError = rowFitError({ ...area, cropName: cropEntryName(first.crop) }, positions, plantsAlong);
  const mixedError: Message | null =
    area.pattern.kind !== 'single' &&
    (!rows ||
      (inRowBand ? inRowBand.count < components.length : bands.some((band) => !band.count)) ||
      (area.pattern.kind === 'alternating' && rows < components.length))
      ? { key: 'planting.validation.componentFit' }
      : null;
  return {
    frame,
    rows,
    rowPositionCm,
    bands,
    inRowBand,
    plantCount: rowPlantCount(rows, bands, inRowBand, area.pattern.kind),
    error: fitError ?? mixedError,
  };
}
