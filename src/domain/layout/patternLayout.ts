/*
 * How the rows of an area are laid out: where the rows fall across the area and where each
 * crop's plants fall along a row. Plants are counted here, before any point is built, so a
 * plan that does not fit or holds too many plants is refused cheaply. See docs/areas.md.
 */

import type { Translator } from '@/shared/i18n/i18n';

import { patternMinimum } from './areaPlan';
import type { PatternRowArea } from './areaPlan';
import { balancedAreaLayout } from './balancedAreaLayout';
import type { RowLayout } from './balancedAreaLayout';
import { GRID_SIZE_CM, ceilToGridCm, centredOffsetCm } from './garden';
import { effectiveClearances } from './plantClearances';
import { MAX_AREA_ROWS, MAX_PREVIEW_PLANTS } from './plantingPlan';
import { patternComponents } from './rowPattern';
import type { RowComponent } from './rowPattern';

/** The plants of one crop along a row, and the stretch of the row that crop takes. */
export type Band = {
  readonly entry: RowComponent;
  readonly start: number;
  readonly end: number;
  readonly step: number;
  readonly count: number;
  readonly intervalStart: number;
  readonly intervalEnd: number;
};

// A stretch along a row, in cm on the bed.
type Stretch = { readonly start: number; readonly end: number };

/** The rows of an area with the stretch each crop takes along them. */
export type PatternRowLayout = RowLayout & {
  readonly bands: readonly Band[];
  /** The band every crop shares when crops alternate along a row; null for the other patterns. */
  readonly inRowBand: Band | null;
  /** How many plants the rows hold across all crops. */
  readonly candidates: number;
};

/** The rows of one area and the plants each crop would have along them. */
export function layoutPatternRows(area: PatternRowArea, t: Translator): PatternRowLayout {
  const entries = patternComponents(area.pattern),
    first = entries[0];
  const proxy = {
    ...area,
    plantSpacingCm: area.pattern.kind === 'single' ? first.plantSpacingCm : GRID_SIZE_CM,
    minimumClearanceCm: patternMinimum(area),
    cropName: first.plant.name,
  };
  const rows = balancedAreaLayout(proxy, t),
    margins = effectiveClearances(proxy);
  const alongOrigin = rows.alongWidth ? area.xCm : area.yCm,
    alongSize = rows.alongWidth ? area.widthCm : area.lengthCm;
  const near = rows.alongWidth ? margins.left : margins.top,
    far = rows.alongWidth ? margins.right : margins.bottom;
  const row = { start: alongOrigin, end: alongOrigin + alongSize };
  const planted = { start: row.start + near, end: row.end - far };
  const bands = entries.map((entry) => band(entry, planted, row));
  const alternating = area.pattern.kind === 'alternating';
  const inRowBand =
    area.pattern.kind === 'in-row'
      ? band({ ...first, plantSpacingCm: Math.max(...entries.map((entry) => entry.plantSpacingCm)) }, planted, row)
      : null;
  const candidates = candidateCount(rows.rows, bands, inRowBand, area.pattern.kind);
  const mixedError =
    area.pattern.kind !== 'single' &&
    (!rows.rows ||
      (inRowBand
        ? inRowBand.count < entries.length
        : bands.some((b) => !b.count || b.intervalEnd <= b.intervalStart)) ||
      (alternating && rows.rows < entries.length))
      ? t('planting.validation.componentFit')
      : null;
  return { ...rows, bands, inRowBand, candidates, error: rows.error ?? mixedError };
}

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
function band(entry: RowComponent, planted: Stretch, row: Stretch): Band {
  const step = ceilToGridCm(entry.plantSpacingCm),
    count = Math.max(0, Math.floor((planted.end - planted.start) / step) + 1);
  const start = planted.start + centredOffsetCm(planted.end - planted.start - (count - 1) * step);
  return {
    entry,
    start,
    end: start + (count - 1) * step,
    step,
    count,
    intervalStart: row.start,
    intervalEnd: row.end,
  };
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
