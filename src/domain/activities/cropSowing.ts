/*
 * An area with several crops, each planted its own way: a crop that is not transplanted is sown in
 * place by an activity of its own, at its positions, whatever the others do. The database cuts the
 * change the same way when it schedules one (`private.crop_sowing_change`).
 * See docs/mixed-crop-planting.md, "Each crop by its own method".
 */

import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropIdentity } from '@/domain/layout/cropSnapshot';

import type { ActivityProposal } from './activityProposals';

/** The only crop of its area that an activity sows in place; nothing for work on the whole area. */
export function sownCrop({ changes }: Pick<ActivityProposal, 'changes'>): string | undefined {
  const change = changes?.[0];
  return change?.facet === 'crop-sowing' ? change.cropKey : undefined;
}

/** The crop of its area that an activity plants, when it plants only one: transplanted or sown. */
export const plantedCrop = (activity: ActivityProposal): string | undefined =>
  activity.transplantCropKey ?? activity.transplantBatch?.cropKey ?? sownCrop(activity);

/** Of the crops of its area, those a planting puts in. */
export function cropsSown<Crop extends Pick<CropIdentity, 'id' | 'cultivarId'>>(
  planting: Pick<ActivityProposal, 'changes'>,
  crops: readonly Crop[],
): readonly Crop[] {
  const only = sownCrop(planting);
  return only === undefined ? crops : crops.filter((crop) => cropSelectionKey(crop) === only);
}

/** A planting of an area as the sowing of one of its crops, at the positions still free for it. */
export const cropSowing = (
  planting: ActivityProposal,
  cropKey: string,
  positions: readonly string[],
): ActivityProposal => ({
  ...planting,
  changes: planting.changes?.map((change) =>
    change.facet === 'crop' ? { ...change, facet: 'crop-sowing', cropKey, positions } : change,
  ),
});
