/*
 * The rows of an area before they are laid out: which way they run, how many and how far apart
 * at first, and the limits of a bed's rows: 20,000 plants, as in the database.
 * See docs/planting.md, "Persistence and geometry".
 */

import type { PlantSnapshot } from './cropSnapshot';
import { GRID_SIZE_CM } from './garden';

export const DEFAULT_AREA_ROWS = 2;

/** The row spacing of a crop the catalogue gives none for: the closest rows the grid allows. */
export const FALLBACK_ROW_SPACING_CM = GRID_SIZE_CM;

export const MAX_PLANTS_PER_BED = 20000;

/** An area never has more rows than a plan has plants. */
export const MAX_AREA_ROWS = MAX_PLANTS_PER_BED;

/** The side of the area its rows run along. */
export const rowDirections = ['width', 'length'] as const;

export type RowDirection = (typeof rowDirections)[number];

export const defaultRowDirection = (bed: { widthCm: number; lengthCm: number }): RowDirection =>
  bed.widthCm >= bed.lengthCm ? 'width' : 'length';

/**
 * The row spacing of a crop placed in rows: its own, else the spacing the area's rows already
 * have, else the fallback. A new area has no rows yet.
 */
export function rowSpacingFor(
  plant: Pick<PlantSnapshot, 'rowSpacingCm'>,
  area: { readonly kind: string; readonly rowSpacingCm?: number } | undefined,
): number {
  const current = area?.kind === 'rows' ? area.rowSpacingCm : undefined;
  return plant.rowSpacingCm ?? (current && current > 0 ? current : FALLBACK_ROW_SPACING_CM);
}
