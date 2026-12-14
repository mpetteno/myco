// How the rows of an area are laid out: where the rows fall across the area and where each
// crop's plants fall along a row. Plants are counted here, before any point is built, so a
// plan that does not fit or holds too many plants is refused cheaply. See docs/areas.md.

import type { Translator } from '@/shared/i18n/i18n';

import { patternMinimum } from './areaPlan';
import type { PatternRowArea } from './areaPlan';
import { balancedAreaLayout } from './balancedAreaLayout';
import { GRID_SIZE_CM, ceilToGridCm, centredOffsetCm } from './garden';
import { effectiveClearances } from './plantClearances';
import { MAX_AREA_ROWS, MAX_PREVIEW_PLANTS } from './plantingPlan';
import { patternComponents } from './rowPattern';
import type { RowComponent } from './rowPattern';

/** The plants of one crop along a row, and the stretch of the row that crop takes. */
export type Band = {
  entry: RowComponent;
  start: number;
  end: number;
  step: number;
  count: number;
  intervalStart: number;
  intervalEnd: number;
};
function band(entry: RowComponent, near: number, far: number, intervalStart: number, intervalEnd: number): Band {
  const step = ceilToGridCm(entry.plantSpacingCm),
    count = Math.max(0, Math.floor((far - near) / step) + 1);
  const start = near + centredOffsetCm(far - near - (count - 1) * step);
  return { entry, start, end: start + (count - 1) * step, step, count, intervalStart, intervalEnd };
}

export type PatternRowLayout = ReturnType<typeof layoutPatternRows>;
/** The rows of one area and the plants each crop would have along them. */
export function layoutPatternRows(area: PatternRowArea, t: Translator) {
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
  const bands = entries.map((entry) =>
    band(entry, alongOrigin + near, alongOrigin + alongSize - far, alongOrigin, alongOrigin + alongSize),
  );
  const alternating = area.pattern.kind === 'alternating';
  const inRowBand =
    area.pattern.kind === 'in-row'
      ? band(
          { ...first, plantSpacingCm: Math.max(...entries.map((entry) => entry.plantSpacingCm)) },
          alongOrigin + near,
          alongOrigin + alongSize - far,
          alongOrigin,
          alongOrigin + alongSize,
        )
      : null;
  const candidates = inRowBand
    ? rows.rows * inRowBand.count
    : alternating
      ? bands.reduce((sum, b, i) => sum + Math.max(0, Math.floor((rows.rows - 1 - i) / bands.length) + 1) * b.count, 0)
      : rows.rows * bands.reduce((sum, b) => sum + b.count, 0);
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
  areas: PatternRowArea[],
  t: Translator,
): { layouts: PatternRowLayout[]; error: string | null } {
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
