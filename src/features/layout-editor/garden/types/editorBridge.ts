/*
 * What the garden workspace and a mounted garden editor pass each other. Through the bridge the
 * workspace asks an editor to finish its saves before leaving (the answer is the reason it
 * cannot, or null), whether an open bed's plan is unsaved, and reads or replaces the garden the
 * editor holds.
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';

export type HistoryDraftBridge = {
  beforeLeaving: () => Promise<string | null>;
  /** Whether a bed open in the editor shows a plan the garden has not taken. */
  bedUnsaved?: () => boolean;
  getCurrent: () => SavedGarden;
  getEditingBedId?: () => string | null;
  adopt?: (garden: SavedGarden) => void;
};
