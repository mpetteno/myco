/*
 * How many rows and plants an area keeps when it has a maximum number of plants and room for more.
 * The plants kept are spread over the whole area, so the gaps widen: a chosen number of rows stays
 * while each can hold a plant, and automatic rows thin out as much as the plants along them do.
 * The database counts the same plants (`private.pattern_layout` and `private.row_plants`).
 * See docs/planting.md, "Maximum number of plants".
 */

import { MAX_PLANTS_PER_BED } from './areaRows';
import { patternComponents } from './rowPattern';
import type { RowPattern } from './rowPattern';

/** The rows an area has room for. Row `i` holds up to `capacities[i % capacities.length]` plants. */
export type RowRoom = {
  readonly rows: number;
  readonly capacities: readonly number[];
  /** Whether the number of rows was chosen, not worked out from their distance. */
  readonly rowsChosen: boolean;
  /** The fewest rows the pattern needs, and the fewest plants in each. */
  readonly minimumRows: number;
  readonly minimumPerRow: number;
};

/** The rows an area has, how many plants they hold together and each of them alone. */
export type PlantedRows = {
  readonly rows: number;
  readonly plantCount: number;
  readonly plantsInRow: (rowIndex: number) => number;
};

/** Whether an area's maximum number of plants, when it has one, leaves a plant to each crop of its pattern. */
export const validMaxPlants = ({ maxPlants, pattern }: { maxPlants?: number; pattern: RowPattern }): boolean =>
  maxPlants === undefined ||
  (Number.isSafeInteger(maxPlants) &&
    maxPlants >= patternComponents(pattern).length &&
    maxPlants <= MAX_PLANTS_PER_BED);

/** The rows as planted: all there is room for, or at most `maxPlants` plants. */
export function plantedRows(room: RowRoom, maxPlants: number | undefined): PlantedRows {
  const { rows, capacities } = room;
  const plantCount = plantsInRows(rows, capacities);
  if (maxPlants === undefined || plantCount <= maxPlants)
    return { rows, plantCount, plantsInRow: (rowIndex) => capacities[rowIndex % capacities.length] };
  const kept = keptRows(room, maxPlants);
  // Every row has a plant; the others are shared out by the room each row has left.
  const extraRoom = (count: number) => plantsInRows(count, capacities) - count;
  const total = Math.min(maxPlants, plantsInRows(kept, capacities)),
    extra = total - kept,
    allRoom = extraRoom(kept);
  const extraBefore = (rowIndex: number) => (allRoom ? Math.ceil((extra * extraRoom(rowIndex)) / allRoom) : 0);
  return {
    rows: kept,
    plantCount: total,
    plantsInRow: (rowIndex) => 1 + extraBefore(rowIndex + 1) - extraBefore(rowIndex),
  };
}

// The plants the first rows have room for.
function plantsInRows(rows: number, capacities: readonly number[]): number {
  return capacities.reduce(
    (sum, capacity, index) => sum + capacity * (Math.floor((rows - 1 - index) / capacities.length) + 1),
    0,
  );
}

// The rows left by the limit. Automatic rows are the fewest that hold the plants and are thinned out
// no more than the plants along them are, so an area does not end with one long row.
function keptRows({ rows, capacities, rowsChosen, minimumRows, minimumPerRow }: RowRoom, maxPlants: number): number {
  const most = Math.min(rows, Math.floor(maxPlants / minimumPerRow));
  if (rowsChosen) return most;
  for (let kept = minimumRows; kept < most; kept++) {
    const room = plantsInRows(kept, capacities);
    if (room >= maxPlants && (kept - 1) * (room - kept) >= (maxPlants - kept) * (rows - 1)) return kept;
  }
  return most;
}
