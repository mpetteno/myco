/* How a bed gets a new name: the save, and what the garden editor knows of the beds already recorded. */

import type { BedRename } from '@/domain/gardens/bedRename';
import type { Bed } from '@/domain/layout/bed';

/** Gives a recorded bed a new name, wherever it has the old one. */
export type SaveBedName = (rename: BedRename) => Promise<void>;

/** The garden as recorded today, whose beds are renamed on every day and in every draft. */
export type RecordedBedNames = {
  readonly beds: readonly Pick<Bed, 'id' | 'name'>[];
  readonly save: SaveBedName;
  /** Reads the garden again, once someone else has changed it. */
  readonly onReload: () => void;
};

/** What renaming a bed in a draft needs to know; nothing is recorded before the first record. */
export type DraftBedNames = { readonly recorded: RecordedBedNames | undefined };

/** How one bed is renamed. */
export type BedNaming = {
  /** Whether the bed is recorded, so that its name changes everywhere. */
  readonly recorded: boolean;
  readonly save: SaveBedName;
  readonly onReload: () => void;
};
