/*
 * The size of a garden and the 5 cm grid that beds, areas, composters and plants lie on, with
 * the ways a length in cm is brought to the grid. The database refuses a position or a size
 * that is off the grid.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

export const GRID_SIZE_CM = 5;

export type SizeCm = {
  readonly widthCm: number;
  readonly lengthCm: number;
};

export function snapToGridCm(valueCm: number): number {
  return Math.round(valueCm / GRID_SIZE_CM) * GRID_SIZE_CM;
}

/** Rounds a measure up to the grid. */
export function ceilToGridCm(valueCm: number): number {
  return Math.ceil(valueCm / GRID_SIZE_CM) * GRID_SIZE_CM;
}

/** Whether a measure is a whole number of grid steps. */
export function isOnGridCm(valueCm: number): boolean {
  return Number.isSafeInteger(valueCm) && valueCm % GRID_SIZE_CM === 0;
}

/** Half of a length, rounded to the nearest grid step: the offset that centres what is left over. */
export function centredOffsetCm(spareCm: number): number {
  return Math.round(spareCm / (2 * GRID_SIZE_CM)) * GRID_SIZE_CM;
}

/** Half of a length, rounded down to the grid. */
export function halfOnGridCm(lengthCm: number): number {
  return Math.floor(lengthCm / (2 * GRID_SIZE_CM)) * GRID_SIZE_CM;
}

/** Why a typed size that `parseDimensionCm` refuses is refused. */
export function dimensionProblem(value: string): 'gardens.dimensionTooLarge' | 'gardens.dimensionInvalid' {
  return Number(value) > GRID_SIZE_CM ? 'gardens.dimensionTooLarge' : 'gardens.dimensionInvalid';
}

/** A typed size in cm, snapped to the grid; null when it is not a number, is under one step or is too large to store. */
export function parseDimensionCm(value: string): number | null {
  const valueCm = Number(value);
  const snappedCm = snapToGridCm(valueCm);
  if (!Number.isFinite(valueCm) || valueCm < GRID_SIZE_CM || !Number.isSafeInteger(snappedCm)) {
    return null;
  }
  return snappedCm;
}
