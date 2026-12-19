/*
 * How the rows of an area are laid out: where the rows fall across the area and where each
 * crop's plants fall along a row. Plants are counted here, before any point is built, so a
 * plan that does not fit or holds too many plants is refused cheaply. See docs/areas.md.
 */

import type { Translator } from '@/shared/i18n/i18n';

import { patternMinimum } from './areaPlan';
import type { PatternRowArea } from './areaPlan';
import { rowFitError, rowPositions, spread } from './balancedAreaLayout';
import type { RowPositions, Spread } from './balancedAreaLayout';
import type { RowFrame } from './geometry';
import { MAX_AREA_ROWS, MAX_PREVIEW_PLANTS } from './plantingPlan';
import { patternComponents } from './rowPattern';
import type { RowComponent } from './rowPattern';

/** The plants of one crop along a row, and the stretch of the row that crop takes. */
export type Band = Spread & {
  readonly entry: RowComponent;
  readonly intervalStart: number;
  readonly intervalEnd: number;
};

/** The rows of an area with the stretch each crop takes along them. */
export type PatternRowLayout = {
  readonly frame: RowFrame;
  readonly rows: number;
  readonly rowPosition: (index: number) => number;
  readonly bands: readonly Band[];
  /** The band every crop shares when crops alternate along a row; null for the other patterns. */
  readonly inRowBand: Band | null;
  /** How many plants the rows hold across all crops. */
  readonly candidates: number;
  /** Why the rows do not fit, in the reader's language; null when they do. */
  readonly error: string | null;
};

/** Lays out every row area of a plan, in order. The error says why the rows cannot be planted:
 * one does not fit, there are too many rows or plants, or no plant fits at all. */
export function layoutRowAreas(
  areas: readonly PatternRowArea[],
  t: Translator,
): { layouts: readonly PatternRowLayout[]; error: string | null } {
  const layouts = areas.map((area) => layoutPatternRows(area, t));
  const fail = (error: string) => ({ layouts: [], error });
  let candidates = 0;
  for (const item of layouts) {
    if (item.error) return fail(item.error);
    if (item.rows > MAX_AREA_ROWS) return fail(t('planting.validation.tooManyRows'));
    candidates += item.candidates;
    if (!Number.isSafeInteger(candidates) || candidates > MAX_PREVIEW_PLANTS)
      return fail(t('planting.validation.tooManyPlants'));
  }
  if (areas.length && !candidates) return fail(t('planting.validation.noRowPlants'));
  return { layouts, error: null };
}

// Spreads one crop over the planted stretch of a row; `row` is the whole row, clearances included.
function band(entry: RowComponent, { planted, row }: RowPositions): Band {
  return { ...spread(entry.plantSpacingCm, planted), entry, intervalStart: row.start, intervalEnd: row.end };
}

// How many plants the rows hold: alternating rows give each crop every few rows only.
function candidateCount(
  rowCount: number,
  bands: readonly Band[],
  inRowBand: Band | null,
  kind: PatternRowArea['pattern']['kind'],
): number {
  if (inRowBand) return rowCount * inRowBand.count;
  if (kind === 'alternating')
    return bands.reduce(
      (sum, b, i) => sum + Math.max(0, Math.floor((rowCount - 1 - i) / bands.length) + 1) * b.count,
      0,
    );
  return rowCount * bands.reduce((sum, b) => sum + b.count, 0);
}

// The rows of one area and the plants each crop would have along them.
function layoutPatternRows(area: PatternRowArea, t: Translator): PatternRowLayout {
  const entries = patternComponents(area.pattern),
    first = entries[0];
  const positions = rowPositions({ ...area, minimumClearanceCm: patternMinimum(area) });
  const bands = entries.map((entry) => band(entry, positions));
  const inRowBand =
    area.pattern.kind === 'in-row'
      ? band({ ...first, plantSpacingCm: Math.max(...entries.map((entry) => entry.plantSpacingCm)) }, positions)
      : null;
  const { frame, rows, rowPosition } = positions;
  // One crop fits when its plants do; a mixed row when one grid position does, each crop's own
  // plants being the component check below.
  const plantsAlong = area.pattern.kind === 'single' ? bands[0].count : positions.maxColumns;
  const fitError = rowFitError({ ...area, cropName: first.crop.name }, positions, plantsAlong, t);
  const mixedError =
    area.pattern.kind !== 'single' &&
    (!rows ||
      (inRowBand ? inRowBand.count < entries.length : bands.some((b) => !b.count)) ||
      (area.pattern.kind === 'alternating' && rows < entries.length))
      ? t('planting.validation.componentFit')
      : null;
  return {
    frame,
    rows,
    rowPosition,
    bands,
    inRowBand,
    candidates: candidateCount(rows, bands, inRowBand, area.pattern.kind),
    error: fitError ?? mixedError,
  };
}
