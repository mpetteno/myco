/*
 * The methods of the crops of the bed open in a draft, for the fields of its areas: read from the
 * draft's seedbed, and switched in the garden. An area in turns whose last transplanted crop is
 * sown in place is planted at once first, as one step of the plan that Undo takes back.
 * See docs/areas.md, "Transplant or direct sowing".
 */

import { standsAsRecorded } from '@/domain/layout/standingPlants';
import { cropMethod, leavesNoTransplant } from '@/domain/seedbed/cropMethods';
import type { BedPageModel } from '@/features/layout-editor/bed/hooks/useBedPage';
import type { BedPageInput } from '@/features/layout-editor/bed/types/bedPage';
import type { CropMethods } from '@/features/layout-editor/planting/hooks/CropMethodsContext';

/** The methods of the bed's crops, or null where there is none to choose: outside a draft. */
export function bedCropMethods(
  { bed, garden, host, actions }: BedPageInput,
  { plan, act, canEdit }: Pick<BedPageModel, 'plan' | 'act' | 'canEdit'>,
): CropMethods | null {
  const { onChooseMethod } = actions;
  if (!onChooseMethod || host.correctingRecord) return null;
  const { seedbed } = garden;
  return {
    of: (area, cropKey) =>
      standsAsRecorded(area, cropKey, host.recordedAreas)
        ? undefined
        : cropMethod(seedbed, bed, { bedId: bed.id, areaId: area.id, cropKey }),
    choose: (area, cropKey, method) => {
      const choice = { bedId: bed.id, areaId: area.id, cropKeys: [cropKey], method };
      if (area.succession && leavesNoTransplant(seedbed, choice)) act.updateArea(area.id, { succession: undefined });
      onChooseMethod(choice);
    },
    disabled: !canEdit || plan.dirty,
  };
}
