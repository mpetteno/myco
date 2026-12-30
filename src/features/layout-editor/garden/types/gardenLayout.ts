/* The garden document an open editor lays out, and its save: what the editor's parts call on them. */

import type { BedRename } from '@/domain/gardens/bedRename';
import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { Bed, BedCopy, BedDetails, BedPlanSave } from '@/domain/layout/bed';
import type { ComposterDetails } from '@/domain/layout/composter';
import type { SizeCm } from '@/domain/layout/garden';
import type { RectCm, PointCm } from '@/domain/layout/geometry';
import type { Establishment } from '@/domain/seedbed/seedbed';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { DataError } from '@/shared/errors/dataError';
import type { Message } from '@/shared/i18n/i18n';

/** The garden being laid out and every change that can be made to it. A change that is refused
 * returns the reason, which a screen words while it draws. */
export type GardenLayout = GardenDocument & {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  applyDimensions: (next: SizeCm) => Message | null;
  saveBed: (details: BedDetails, bedId?: string, onCreated?: (id: string) => void) => Message | null;
  moveBed: (bedId: string, proposed: PointCm) => void;
  positionBed: (bedId: string, position: PointCm) => Message | null;
  resizeBed: (bedId: string, bounds: RectCm) => void;
  pasteBed: (copied: BedCopy) => Bed | null;
  renameBed: (bedId: string, name: string) => void;
  deleteBed: (bedId: string) => void;
  renameGarden: (name: string) => Message | null;
  /** Saves a bed's plan; with a size, the bed takes it in the same change. */
  saveBedPlan: (bedId: string, plans: BedPlanSave, size?: SizeCm) => Message | null;
  /** Switches crops of a row area between transplanting and sowing in place. */
  chooseCropMethod: (choice: Establishment) => void;
  saveComposter: (details: ComposterDetails, id?: string, onCreated?: (id: string) => void) => Message | null;
  moveComposter: (id: string, proposed: PointCm) => void;
  deleteComposter: (id: string) => void;
};

/** The save of the garden document: where it stands, what may change, and what the editor asks of it. */
export type GardenPersistence = {
  readonly status: GardenSaveStatus;
  /** The garden changed elsewhere: every edit waits for Reload, while the camera still moves. */
  readonly locked: boolean;
  /** Whether the document may change now: not locked, and no workflow running. */
  readonly canEdit: boolean;
  /** Sends what a failed save left waiting again. */
  readonly retry: () => Promise<void>;
  /** Waits for the saves; the failure, or null. */
  readonly beforeLeaving: () => Promise<DataError | null>;
  /** Drops what a failed save left waiting. */
  readonly discard: () => void;
  readonly lastSavedGarden: () => SavedGarden;
  readonly adopt: (garden: SavedGarden) => void;
  /** Takes the new name the database gave a bed of the garden as last saved. */
  readonly followRename: (rename: BedRename) => void;
};
