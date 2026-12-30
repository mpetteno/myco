/*
 * Work the areas of a bed take together, as one activity in the place of the first of them: the mulch
 * of those that need the same one, or lose theirs; the plants that go, from an area a draft empties
 * or among those it keeps; and the ground of those a layout prepares one by one.
 * See docs/activities.md, "Schedule a draft".
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { areaKey, areaPlanFromBed } from '@/domain/layout/areaPlan';
import { mulchKey } from '@/domain/layout/mulchPlan';

import { clearsMulch, takesPlantsOut } from './activityOrder';
import type { PlanDocuments } from './activityOrder';
import { scopeAreas } from './activityProposals';
import type { ActivityProposal } from './activityProposals';
import { mulchLayer } from './mulchLayers';

/**
 * The proposals with those of a bed's areas that are done together as one. Mulch is shared by the areas
 * laid alike, layer by layer when it is laid so, and areas that go with their mulch are cleared before
 * the ground is laid out, so apart from the others. A proposal alone of its kind stays as it is. The
 * areas of one go in the order of the drawing, those the draft no longer has by the place they had.
 */
export function withSharedWork(
  { garden, base }: PlanDocuments & { readonly garden: SavedGarden },
  proposals: readonly ActivityProposal[],
): ActivityProposal[] {
  const kind = sharedKind(garden);
  // The draft's own areas last, so that they win over the areas the bed had before.
  const places = new Map(
    [...base.beds, ...garden.beds].flatMap((bed) =>
      scopeAreas(bed).map((areaId, index) => [areaKey({ bedId: bed.id, areaId }), index] as const),
    ),
  );
  const place = (proposal: ActivityProposal) => places.get(areaKey(proposal)) ?? 0;
  const shared = new Map<string, ActivityProposal[]>();
  for (const proposal of proposals) {
    const key = kind(proposal);
    if (key) shared.set(key, [...(shared.get(key) ?? []), proposal]);
  }
  return proposals.flatMap((proposal) => {
    const together = shared.get(kind(proposal) ?? '') ?? [];
    if (together.length < 2) return [proposal];
    const { type, bedId } = proposal;
    const inPlace = [...together].sort((a, b) => place(a) - place(b));
    return proposal === together[0] ? [{ type, bedId, changes: inPlace.flatMap(({ changes }) => changes ?? []) }] : [];
  });
}

// What the work of an area is done together with: nothing for work that is done on its own.
function sharedKind(garden: SavedGarden): (proposal: ActivityProposal) => string | undefined {
  const laid = new Map(
    garden.beds.flatMap((bed) =>
      areaPlanFromBed(bed).areas.map((area) => [areaKey({ bedId: bed.id, areaId: area.id }), mulchKey(area.mulch)]),
    ),
  );
  return (proposal) => {
    const { type, bedId, areaId } = proposal;
    if (!bedId || !areaId) return undefined;
    if (takesPlantsOut(proposal)) return sharedKey(bedId, 'plants');
    if (type === 'layout') return sharedKey(bedId, 'ground');
    if (type !== 'mulch') return undefined;
    const layer = mulchLayer(proposal)?.number;
    if (clearsMulch(proposal))
      return sharedKey(bedId, 'cleared', !!proposal.changes?.some(({ leaves }) => leaves), layer);
    const mulch = laid.get(areaKey(proposal));
    return mulch ? sharedKey(bedId, 'mulch', mulch, layer) : undefined;
  };
}

// One text for work the areas of a bed take together: the same for the same bed and the same work.
const sharedKey = (bedId: string, ...work: readonly (string | number | boolean | undefined)[]): string =>
  JSON.stringify([areaKey({ bedId }), ...work]);
