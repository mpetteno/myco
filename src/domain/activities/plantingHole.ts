/*
 * The crops the catalogue feeds in the planting hole, as one more line of the work that plants
 * them. The catalogue may be read after the plan opens, so the line joins the row where it is shown
 * and sent, and is stored only with a list that a person changed.
 */

import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropIdentity } from '@/domain/layout/cropSnapshot';

import { takesPlantsOut } from './activityOrder';
import type { ActivityProposal } from './activityProposals';
import { MAX_WORK_ITEMS } from './activityWork';
import type { WorkItem } from './activityWork';
import { cropsSown } from './cropSowing';
import { fedCrops } from './preparationAmendments';
import { workItemKey, writtenItems } from './workItems';
import type { KeptWork, WorkLine } from './workItems';

/** The crops of a planting in rows, or of a transplant, that are fed in the planting hole. */
export function holeFedCrops(
  activity: ActivityProposal,
  garden: GardenDocument,
  references: ReferenceTablesWithCrops | null,
): CropIdentity[] {
  if (!references) return [];
  return cropsPutInGround(activity, garden, 'rows').filter(
    ({ id, cultivarId }) => effectiveGuidance(references, id, cultivarId).feed_in_planting_hole,
  );
}

/**
 * The crops an activity puts in the ground, once each: those a transplant takes from the seedbed,
 * or those of the areas a planting plants or sows; of its areas in rows alone, when asked.
 */
export function cropsPutInGround(activity: ActivityProposal, garden: GardenDocument, only?: 'rows'): CropIdentity[] {
  if (activity.type === 'transplant') return activity.seedbedLines?.map(({ crop }) => crop) ?? [];
  if (activity.type !== 'planting' || takesPlantsOut(activity)) return [];
  const crops = garden.beds
    .filter((bed) => !activity.bedId || bed.id === activity.bedId)
    .flatMap((bed) => areaPlanFromBed(bed).areas)
    .filter((area) => (!only || area.kind === 'rows') && (!activity.areaId || area.id === activity.areaId))
    .flatMap(fedCrops);
  return [...new Map(cropsSown(activity, crops).map((crop) => [cropSelectionKey(crop), crop])).values()];
}

/** The work of a row with a line that is worked out where it is shown last, unless a person changed or removed it. */
export function withLastLine(work: KeptWork, written: WorkLine): readonly WorkItem[] {
  const [line] = writtenItems([written]);
  const items = (work.workItems ?? []).filter(({ id }) => id !== line.id);
  const known = [...items.map(({ id }) => workItemKey(id)), ...(work.removedWork ?? [])];
  return known.includes(workItemKey(line.id)) || items.length >= MAX_WORK_ITEMS ? items : [...items, line];
}
