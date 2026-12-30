/*
 * What the garden workspace and a mounted garden editor pass each other. Through the bridge the
 * workspace asks an editor to finish its saves before leaving (the answer is the failure that
 * stops it, or null), whether an open bed's plan is unsaved, reads or replaces the garden the
 * editor holds, and gives it a bed's new name.
 */

import type { BedRename } from '@/domain/gardens/bedRename';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { DataError } from '@/shared/errors/dataError';

export type EditorBridge = {
  beforeLeaving: () => Promise<DataError | null>;
  /** Whether a bed open in the editor shows a plan the garden has not taken. */
  bedUnsaved?: () => boolean;
  lastSavedGarden: () => SavedGarden;
  getEditingBedId?: () => string | null;
  adopt?: (garden: SavedGarden) => void;
  /** Waits for the saves alone, whatever a bed open in the editor shows; the failure, or null. */
  finishSaves?: () => Promise<DataError | null>;
  /** Takes the new name the database gave a bed of the garden as last saved. */
  followRename?: (rename: BedRename) => void;
};
