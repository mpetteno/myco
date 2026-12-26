/*
 * The rows of an area before they are laid out: which way they run, how many and how far apart
 * at first, and the most plants a bed may hold, as in the database.
 * See docs/planting.md, "Persistence and geometry".
 */

import type { CropSnapshot } from './cropSnapshot';
import { GRID_SIZE_CM } from './garden';

export const DEFAULT_AREA_ROWS = 2;

/** The row spacing of a crop the catalogue gives none for: the closest rows the grid allows. */
export const FALLBACK_ROW_SPACING_CM = GRID_SIZE_CM;

/**
 * No bed comes near this many: it stops a size typed by mistake from laying out more plants than
 * a browser can draw. The database has the same, `private.max_plants_per_bed`.
 */
export const MAX_PLANTS_PER_BED = 1_000_000;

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
  crop: Pick<CropSnapshot, 'rowSpacingCm'>,
  area: { readonly kind: string; readonly rowSpacingCm?: number } | undefined,
): number {
  const current = area?.kind === 'rows' ? area.rowSpacingCm : undefined;
  return crop.rowSpacingCm ?? (current && current > 0 ? current : FALLBACK_ROW_SPACING_CM);
}
