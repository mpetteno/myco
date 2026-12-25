/*
 * How a bed of a draft gets a new name, from the garden map or from the bed's settings: a recorded
 * bed takes it everywhere, and one that only the draft has takes it there. See
 * docs/actual-state.md, "Rename a bed".
 */

import type { Bed } from '@/domain/layout/bed';
import type { BedNaming, DraftBedNames } from '@/features/layout-editor/garden/types/bedNames';
import type { GardenLayout } from '@/features/layout-editor/garden/types/gardenLayout';
import { dataErrorOfKind } from '@/shared/errors/dataError';

/** Refuses a new name while it is not known which beds are recorded. */
export const namingUnread: BedNaming = {
  recorded: true,
  save: async () => {
    throw dataErrorOfKind('offline');
  },
  onReload: () => {},
};

/** How `bed` is renamed in the draft `layout` shows. */
export function bedNaming(
  bed: Pick<Bed, 'id' | 'name'>,
  { recorded }: DraftBedNames,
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
