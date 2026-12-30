/*
 * How a bed gets a new name: the rename a typed name asks for, and how a bed of a draft takes
 * one, from the garden map or from the bed's settings: a recorded bed takes it everywhere, and
 * one that only the draft has takes it there. See docs/actual-state.md, "Rename a bed".
 */

import type { BedRename } from '@/domain/gardens/bedRename';
import type { Bed } from '@/domain/layout/bed';
import type {
  BedNamesUnread,
  BedNaming,
  DraftBedNames,
  RecordedBeds,
} from '@/features/layout-editor/garden/types/bedNames';
import type { GardenLayout } from '@/features/layout-editor/garden/types/gardenLayout';
import { dataError } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** Why a bed's name cannot be changed yet, in words. */
export const bedNameUnreadTexts = {
  loading: 'editor.bedNameUnread',
  failed: 'editor.bedNameUnreadable',
} as const satisfies Record<BedNamesUnread, TranslationKey>;

/** The beds the recorded garden has, once it is read; none before the first record. */
export const recordedBeds = (names: DraftBedNames | undefined): RecordedBeds | undefined =>
  names?.status === 'ready' ? names.recorded : undefined;

/** Why the beds of a draft take no new name yet; nothing once the recorded garden is read, or outside a draft. */
export const bedNamesUnread = (names: DraftBedNames | undefined): BedNamesUnread | undefined =>
  !names || names.status === 'ready' ? undefined : names.status;

/**
 * Takes no new name while the recorded garden is not read, so that it is not known which beds are
 * recorded: the bed counts as recorded, so its name is not saved with its size either.
 */
export function namingUnread(unread: BedNamesUnread): BedNaming {
  return {
    unread,
    recorded: true,
    save: async () => {
      throw dataError(bedNameUnreadTexts[unread]);
    },
    onReload: () => {},
  };
}

/** The rename that gives `bed` the name typed, without the spaces around it; none when the bed has that name. */
export function renameTo(bed: Pick<Bed, 'id' | 'name'>, typed: string): BedRename | undefined {
  const name = typed.trim();
  return name === bed.name ? undefined : { bedId: bed.id, was: bed.name, name };
}

/** How `bed` is renamed in the draft `layout` shows, by the beds the recorded garden has. */
export function bedNaming(
  bed: Pick<Bed, 'id' | 'name'>,
  recorded: RecordedBeds | undefined,
  layout: Pick<GardenLayout, 'renameBed'>,
): BedNaming {
  const was = recorded?.beds.find(({ id }) => id === bed.id)?.name;
  return {
    recorded: was !== undefined,
    save: async ({ bedId, name }) => {
      if (recorded && was !== undefined && was !== name) await recorded.save({ bedId, was, name });
      // The draft followed that save if it had the recorded name; else it takes the new one here.
      if (was !== bed.name) layout.renameBed(bedId, name);
    },
    onReload: () => recorded?.onReload(),
  };
}
