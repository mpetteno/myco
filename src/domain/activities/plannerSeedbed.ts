/*
 * What the plan screen changes in the seedbed before the draft is saved: the link of a
 * transplant added by hand, marked as managed by the plan and for transplanting only.
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { emptySeedbed } from '@/domain/seedbed/seedbed';
import type { SeedbedLink, SeedbedLinkTarget } from '@/domain/seedbed/seedbed';

import type { DraftSource } from './gardenTimeline';
import { scopedRowSeedbed } from './plannerRows';
import type { PlannerRow } from './plannerRows';

/** The seedbed link of a transplant added by hand. */
export type SeedbedChange = {
  readonly link: SeedbedLinkTarget;
  readonly manualTransplantId: string;
};

/** The garden with the seedbed changes applied. The same garden when they change nothing. */
export function gardenWithSeedbedChanges<Garden extends GardenDocument>(
  garden: Garden,
  savedLinks: ReadonlyMap<string, SeedbedLink>,
  changes: ReadonlyMap<string, SeedbedChange>,
): Garden {
  if (!changes.size) return garden;
  const seedbed = garden.seedbed ?? emptySeedbed;
  const links = new Map(savedLinks);
  let changed = false;
  for (const [key, { link }] of changes) {
    if (links.has(key)) continue;
    changed = true;
    const { bedId, areaId, cropKey } = link;
    links.set(key, { bedId, areaId, cropKey, sowingManagedInPlanner: true, transplantOnly: true });
  }
  return changed ? { ...garden, seedbed: { ...seedbed, links: [...links.values()] } } : garden;
}

/** How rows read while seedbed links are changed and not saved: a transplant added by hand takes the lines the garden now gives it. */
export function seedbedProjection(
  garden: DraftSource['garden'],
  changes: ReadonlyMap<string, SeedbedChange>,
): (row: PlannerRow) => PlannerRow {
  return (row) =>
    changes.size && row.activityType === 'transplant' && !row.suggestion && !row.sowingBatchId
      ? { ...row, seedbedPlan: scopedRowSeedbed(garden, 'transplant', row) }
      : row;
}
