/* How a bed gets a new name: the save, and what the garden editor knows of the beds already recorded. */

import type { BedRename } from '@/domain/gardens/bedRename';
import type { Bed } from '@/domain/layout/bed';

/** Gives a recorded bed a new name, wherever it has the old one. */
export type SaveBedName = (rename: BedRename) => Promise<void>;

/**
 * The beds of the garden as recorded today, and how one is renamed on every day and in every
 * draft. Each comes with its name and with its areas, which say what a draft changed in it.
 */
export type RecordedBeds = {
  readonly beds: readonly Pick<Bed, 'id' | 'name' | 'areaPlan'>[];
  readonly save: SaveBedName;
  /** Reads the garden again, once someone else has changed it. */
  readonly onReload: () => void;
};

/**
 * What renaming a bed in a draft needs of the recorded garden: it is still being read, its read
 * failed, or it is read, with the beds it records; nothing is recorded before the first record.
 */
export type DraftBedNames =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly recorded: RecordedBeds | undefined };

/** Why it is not known which beds are recorded: the recorded garden is still being read, or its read failed. */
export type BedNamesUnread = Exclude<DraftBedNames['status'], 'ready'>;

/** How one bed is renamed. */
export type BedNaming = {
  /** Why no new name is saved yet; absent once the recorded garden is read, so that it is known where a name goes. */
  readonly unread?: BedNamesUnread;
  /** Whether the bed is recorded, so that its name changes everywhere. */
  readonly recorded: boolean;
  readonly save: SaveBedName;
  readonly onReload: () => void;
};
