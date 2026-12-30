/*
 * What work waits for before it can be recorded: the mulch layers under its own, or the clearing
 * of an area that goes and still stands where the work lays out the ground. The database refuses
 * such work too (`P4528`, `P4529`). See docs/activities.md, "Clearing mulch and plants".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { overlaps } from '@/domain/layout/geometry';
import type { RectCm } from '@/domain/layout/geometry';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { isObject } from '@/shared/types/isObject';

import type { ActivityChange, ActivityProposal } from './activityProposals';
import { waitsForLayers } from './mulchLayers';

/** The words for what the work waits for in the recorded garden; nothing for work that can be recorded. */
export function recordingWaitsFor(
  activity: Pick<ActivityProposal, 'type' | 'changes'>,
  base: GardenDocument,
): TranslationKey | undefined {
  if (waitsForLayers(activity, base)) return 'activity.layersBelowFirst';
  return waitsForClearing(activity, base) ? 'activity.clearingFirst' : undefined;
}

// Whether layout work puts an area where a recorded one, which the work does not touch, still holds plants or mulch.
function waitsForClearing({ type, changes = [] }: Pick<ActivityProposal, 'type' | 'changes'>, base: GardenDocument) {
  if (type !== 'layout') return false;
  const touched = new Set(changes.map(({ area }) => area));
  return changes.some((change) => {
    const place = placeOf(change);
    const bed = place && base.beds.find(({ id }) => id === change.bed);
    return (
      !!bed && areaPlanFromBed(bed).areas.some((area) => !touched.has(area.id) && inUse(area) && overlaps(area, place))
    );
  });
}

// As `private.area_in_use`: rows whose plants were all harvested hold none.
function inUse(area: PlanArea): boolean {
  const planted = area.kind === 'rows' ? area.occupiedPlantPositions?.length !== 0 : area.kind !== 'unplanted';
  return planted || area.mulch.length > 0;
}

// Where a change puts its area; nothing for a change that takes one away, or that is not about an area.
function placeOf({ facet, after }: ActivityChange): RectCm | undefined {
  if ((facet !== 'area' && facet !== 'prepare-area') || !isObject(after)) return undefined;
  const { xCm, yCm, widthCm, lengthCm } = after;
  if (typeof xCm !== 'number' || typeof yCm !== 'number') return undefined;
  return typeof widthCm === 'number' && typeof lengthCm === 'number' ? { xCm, yCm, widthCm, lengthCm } : undefined;
}
