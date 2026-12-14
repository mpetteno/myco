export const GRID_SIZE_CM = 5;

export type GardenDimensions = {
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

export function parseDimensionCm(value: string): number | null {
  const valueCm = Number(value);
  const snappedCm = snapToGridCm(valueCm);
  if (!Number.isFinite(valueCm) || valueCm < GRID_SIZE_CM || !Number.isSafeInteger(snappedCm)) {
    return null;
  }
  return snappedCm;
}
