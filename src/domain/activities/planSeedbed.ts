/*
 * What the plan screen changes in the seedbed: the link of a transplant added by hand, marked as
 * managed by the plan and for transplanting only, before the draft is saved; and the crops of an area switched
 * between sowing in place and transplanting.
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { emptySeedbed, setEstablishment } from '@/domain/seedbed/seedbed';
import type { DraftSeedbed, Establishment, SeedbedLink, SeedbedLinkTarget } from '@/domain/seedbed/seedbed';

import { scopedRowSeedbed } from './draftActivities';
import type { DraftActivity } from './draftActivities';
import type { DraftSource } from './drafts';

/** The seedbed link of a transplant added by hand. */
export type SeedbedLinkChange = {
  readonly link: SeedbedLinkTarget;
  readonly manualTransplantId: string;
};

/** The garden with the seedbed changes applied. The same garden when they change nothing. */
export function gardenWithSeedbedChanges<Garden extends GardenDocument>(
  garden: Garden,
  savedLinks: ReadonlyMap<string, SeedbedLink>,
  changes: ReadonlyMap<string, SeedbedLinkChange>,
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
  changes: ReadonlyMap<string, SeedbedLinkChange>,
): (row: DraftActivity) => DraftActivity {
  return (row) =>
    changes.size && row.activityType === 'transplant' && !row.proposal && !row.sowingBatchId
      ? { ...row, seedbedLines: scopedRowSeedbed(garden, 'transplant', row) }
      : row;
}

/**
 * The seedbed after the planner switches crops of an area between sowing in place and transplanting. A crop
 * the plan sows by hand for this area keeps its sowing managed in the planner, so the review's
 * sowing for it stays hidden: the "direct" step removes the links of the crops, and with them the mark,
 * so a round trip through the select would otherwise bring a second sowing of the crop.
 */
export function plannedEstablishment(
  seedbed: DraftSeedbed,
  choice: Establishment,
  rows: readonly DraftActivity[],
): DraftSeedbed {
  const sownByHand = new Set(
    rows
      .filter((row) => !row.proposal && row.activityType === 'seedbed_sowing')
      .flatMap((row) => row.seedbedLines ?? [])
      .filter((line) => line.sources.some(({ bedId, areaId }) => bedId === choice.bedId && areaId === choice.areaId))
      .map((line) => cropSelectionKey(line.crop)),
  );
  const next = setEstablishment(seedbed, choice);
  return {
    ...next,
    links: next.links.map((link) =>
      link.bedId === choice.bedId && link.areaId === choice.areaId && sownByHand.has(link.cropKey)
        ? { ...link, sowingManagedInPlanner: true }
        : link,
    ),
  };
}
