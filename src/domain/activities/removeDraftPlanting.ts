/*
 * Takes planned sowings and transplants out of a draft's beds and seedbed. A removed sowing takes
 * its seeds sown by hand; a removed transplant takes its crop out of its areas. Throws an error with a
 * message key when the draft no longer holds what is being removed.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { AREA_PLAN_FORMAT, areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea, PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { plantSelectionKey } from '@/domain/layout/cropSnapshot';
import { previewPlan } from '@/domain/layout/planPreview';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import type { SeedbedLine, SeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey, seedbedLinksByKey } from '@/domain/seedbed/seedbed';
import type { ManualSowing, SeedbedLink } from '@/domain/seedbed/seedbed';
import { dataError } from '@/shared/errors/dataError';

// Two positions closer than a hundredth of a millimetre are at the same place.
const PLACE_STEPS_PER_CM = 1000;

type Removal = {
  readonly activityType: SeedbedActivityType;
  readonly seedbedLines: readonly SeedbedLine[];
};

// What a removal reads, and what it collects as it goes through the removed lines.
type Removing = {
  readonly links: ReadonlyMap<string, SeedbedLink>;
  readonly manual: ReadonlyMap<string, ManualSowing>;
  readonly removedLinks: Set<string>;
  readonly removedManual: Set<string>;
  // Bed id → area id → crop keys to take out of that area.
  readonly destinations: Map<string, Map<string, Set<string>>>;
};

export function removeDraftPlanting(document: GardenDocument, removals: readonly Removal[]): GardenDocument {
  const seedbed = document.seedbed;
  if (!seedbed) throw dataError('timeline.sowingRemovalChanged');
  const removing: Removing = {
    links: seedbedLinksByKey(seedbed.links),
    manual: new Map(seedbed.manual.map((entry) => [plantSelectionKey(entry.crop), entry])),
    removedLinks: new Set(),
    removedManual: new Set(),
    destinations: new Map(),
  };
  for (const removal of removals) for (const line of removal.seedbedLines) removeLine(removing, removal, line);
  const beds = bedsAfterRemoval(document, removing);
  return {
    ...document,
    beds,
    seedbed: {
      links: seedbed.links.filter((link) => !removing.removedLinks.has(seedbedLinkKey(link))),
      manual: seedbed.manual.filter((entry) => !removing.removedManual.has(plantSelectionKey(entry.crop))),
    },
  };
}

// A sowing that is not a batch is one sown by hand: it has no destination.
function removeLine(removing: Removing, removal: Removal, { crop: plant, buffer, sources }: SeedbedLine): void {
  const cropKey = plantSelectionKey(plant);
  if (removal.activityType === 'seedbed_sowing') {
    if (buffer > 0 && removing.manual.get(cropKey)?.seeds !== buffer) throw dataError('timeline.sowingRemovalChanged');
    if (buffer > 0) removing.removedManual.add(cropKey);
    return;
  }
  for (const source of sources) removeDestination(removing, cropKey, source);
}

function removeDestination(removing: Removing, cropKey: string, { bedId, areaId }: SeedbedLine['sources'][number]) {
  const link = seedbedLinkKey({ bedId, areaId, cropKey });
  if (!removing.links.has(link)) throw dataError('timeline.sowingRemovalChanged');
  removing.removedLinks.add(link);
  const areas = removing.destinations.get(bedId) ?? new Map<string, Set<string>>();
  const crops = areas.get(areaId) ?? new Set<string>();
  crops.add(cropKey);
  areas.set(areaId, crops);
  removing.destinations.set(bedId, areas);
}

// Every destination must still hold its crop, or the draft changed since the work was planned.
function bedsAfterRemoval(document: GardenDocument, { destinations }: Removing): Bed[] {
  requireAll(destinations, document.beds);
  return document.beds.map((bed) => {
    const targets = destinations.get(bed.id);
    if (!targets) return bed;
    const plan = bed.areaPlan ?? areaPlanFromBed(bed);
    requireAll(targets, plan.areas);
    return { ...bed, areaPlan: { ...plan, areas: plan.areas.flatMap((area) => areaAfterRemoval(bed, targets, area)) } };
  });
}

// Each target's id must still name a bed or an area.
function requireAll(targets: ReadonlyMap<string, unknown>, present: readonly { readonly id: string }[]): void {
  const ids = new Set(present.map((item) => item.id));
  if ([...targets.keys()].some((id) => !ids.has(id))) throw dataError('timeline.sowingRemovalChanged');
}

// An area left empty by a removed transplant is deleted, unless it is mulched.
function areaAfterRemoval(bed: Bed, targets: ReadonlyMap<string, ReadonlySet<string>>, area: PlanArea): PlanArea[] {
  const crops = targets.get(area.id);
  if (!crops) return [area];
  if (area.kind !== 'rows') throw dataError('timeline.sowingRemovalChanged');
  const present = new Set(patternComponents(area.pattern).map((entry) => plantSelectionKey(entry.crop)));
  if ([...crops].some((crop) => !present.has(crop))) throw dataError('timeline.sowingRemovalChanged');
  const next = removeFromArea(area, crops, bed);
  return next.kind === 'unplanted' && !next.mulch.length ? [] : [next];
}

function removeFromArea(area: PatternRowArea, crops: ReadonlySet<string>, bed: Bed): PlanArea {
  const { pattern } = area;
  const components = patternComponents(pattern).filter((component) => !crops.has(plantSelectionKey(component.crop)));
  if (!components.length) {
    const { id, name, xCm, yCm, widthCm, lengthCm, mulch } = area;
    return { id, name, xCm, yCm, widthCm, lengthCm, mulch, kind: 'unplanted', purpose: 'crop', prepared: true };
  }
  // Only mixed rows can have both removed and retained crops.
  if (pattern.kind === 'single') return area;
  const [first] = components;
  let next: RowPattern;
  if (new Set(components.map((component) => plantSelectionKey(component.crop))).size === 1) {
    next = { kind: 'single', crop: first.crop, plantSpacingCm: first.plantSpacingCm };
  } else {
    next = { ...pattern, components };
  }
  return keptPlanting(area, { ...area, pattern: next }, bed, crops);
}

// What a row keeps of its planting once crops leave it: each planted position of a kept crop under
// its id in the new pattern, when the new pattern has the same crop at the same place. A position's id holds its crop's index in the
// pattern, so it changes when a crop before it leaves.
function keptPlanting(
  before: PatternRowArea,
  after: PatternRowArea,
  bed: Bed,
  removed: ReadonlySet<string>,
): PatternRowArea {
  const { occupiedPlantPositions: occupied, ...rest } = after;
  let planted: string[] | undefined;
  if (occupied) {
    const previous = new Map(patternPoints(before, bed).map((point) => [point.positionId, point]));
    const current = new Map(patternPoints(rest, bed).map((point) => [point.place, point.positionId]));
    planted = occupied.flatMap((position) => {
      const point = previous.get(position);
      const id = point && !removed.has(point.crop) ? current.get(point.place) : undefined;
      return id === undefined ? [] : [id];
    });
  }
  return { ...rest, ...(planted ? { occupiedPlantPositions: planted } : {}) };
}

// Every position of a row's pattern, planted or not, with its crop, and its crop and place as one key.
function patternPoints(area: PatternRowArea, bed: Bed): { positionId: string; crop: string; place: string }[] {
  const preview = previewPlan({ version: AREA_PLAN_FORMAT, respectAreaSpacing: false, areas: [area] }, bed, {
    planned: true,
  });
  const at = (cm: number) => Math.round(cm * PLACE_STEPS_PER_CM) / PLACE_STEPS_PER_CM;
  return preview.points.map((point) => {
    const crop = plantSelectionKey(point.crop);
    return { positionId: point.positionId, crop, place: JSON.stringify([crop, at(point.xCm), at(point.yCm)]) };
  });
}
