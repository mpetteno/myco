/* What the draft history panel shows beside the recorded layouts, and how it reloads it. */

import type { GroundObservation } from '@/domain/advice/groundHistory';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { RectCm } from '@/domain/layout/geometry';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';

/** What is recorded on the ground: the latest recorded layout, the crops growing now and those before them. */
export type RecordedGround = {
  latest: GardenEventSnapshot | null;
  current: readonly GroundObservation[];
  previous: readonly GroundObservation[];
};

/** What is recorded on a piece of ground: whether a bed is there, its crops now and before, and its mulch. */
export type GroundSummary = {
  recorded: boolean;
  current: readonly GroundObservation[];
  previous: readonly GroundObservation[];
  mulch: readonly (PlanArea & { bedId: string })[];
};

/** Records loaded for the panel; `items` is undefined until they arrive. */
export type LoadedRecords<T> = { items?: readonly T[]; error: boolean };

/**
 * Whose recorded layouts the panel reads, whether the screen it is drawn in shows (it reads
 * nothing while hidden), and when the layouts were last marked out of date.
 */
export type LayoutsRead = { gardenId: string; shown: boolean; markedAt: number };

/** Whether the work and the seedbed are being reloaded, and how to reload them. */
export type HistoryRefresh = { refreshing: boolean; onRefresh: () => void };

/** An area of a bed, and where it lies in the garden. */
export type PlacedArea = { area: PlanArea; bounds: PlanArea };

/** A bed's areas, and the parts of the bed no area covers. */
export type BedAreas = { areas: readonly PlacedArea[]; remainder: readonly RectCm[] };

/** The bed the history is shown for, its areas and the area chosen, if any. */
export type BedHistoryScope = { bed: Bed; parts: BedAreas; selected?: PlacedArea };
