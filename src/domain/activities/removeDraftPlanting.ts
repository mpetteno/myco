/*
 * Takes planned sowings and transplants out of a draft's beds and seedbed. A removed sowing takes
 * its seeds sown by hand; a removed transplant, or the sowing in place of one crop of an area, takes its
 * crop out of its areas. Throws an error with a
 * message key when the draft no longer holds what is being removed.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed, withoutPlants } from '@/domain/layout/areaPlan';
import type { PlanArea, PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { plantPlaces } from '@/domain/layout/standingPlants';
import type { SeedbedLine, SeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey, seedbedLinksByKey } from '@/domain/seedbed/seedbed';
import type { ManualSowing, SeedbedLink } from '@/domain/seedbed/seedbed';
import { dataError } from '@/shared/errors/dataError';

import type { ActivityChange } from './activityProposals';

type Removal = {
  readonly activityType: SeedbedActivityType;
  readonly seedbedLines: readonly SeedbedLine[];
};

// What a removal reads, and what it collects as it goes through the removed lines.
type Destinations = Map<string, Map<string, Set<string>>>;

type RemovalState = {
  readonly links: ReadonlyMap<string, SeedbedLink>;
  readonly manual: ReadonlyMap<string, ManualSowing>;
  readonly removedLinks: Set<string>;
  readonly removedManual: Set<string>;
  // Bed id → area id → crop keys to take out of that area.
  readonly destinations: Destinations;
};

export function removeDraftPlanting(document: GardenDocument, removals: readonly Removal[]): GardenDocument {
  const seedbed = document.seedbed;
  if (!seedbed) throw dataError('planning.removalChanged');
  const state: RemovalState = {
    links: seedbedLinksByKey(seedbed.links),
    manual: new Map(seedbed.manual.map((entry) => [cropSelectionKey(entry.crop), entry])),
    removedLinks: new Set(),
    removedManual: new Set(),
    destinations: new Map(),
  };
  for (const removal of removals) for (const line of removal.seedbedLines) removeLine(state, removal, line);
  const beds = bedsAfterRemoval(document, state.destinations);
  return {
    ...document,
    beds,
    seedbed: {
      links: seedbed.links.filter((link) => !state.removedLinks.has(seedbedLinkKey(link))),
      manual: seedbed.manual.filter((entry) => !state.removedManual.has(cropSelectionKey(entry.crop))),
    },
  };
}

/** The document without the crops that the changes sow in place, each taken out of its area alone. */
export function removeSownCrops(document: GardenDocument, changes: readonly ActivityChange[]): GardenDocument {
  const destinations: Destinations = new Map();
  for (const { facet, bed, area, cropKey } of changes)
    if (facet === 'crop-sowing' && bed && area && cropKey)
      addDestination(destinations, { bedId: bed, areaId: area }, cropKey);
  return destinations.size ? { ...document, beds: bedsAfterRemoval(document, destinations) } : document;
}

// A sowing that is not a batch is one sown by hand: it has no destination.
function removeLine(state: RemovalState, removal: Removal, { crop, buffer, sources }: SeedbedLine): void {
  const cropKey = cropSelectionKey(crop);
  if (removal.activityType === 'seedbed_sowing') {
    if (buffer > 0 && state.manual.get(cropKey)?.seeds !== buffer) throw dataError('planning.removalChanged');
    if (buffer > 0) state.removedManual.add(cropKey);
    return;
  }
  for (const source of sources) removeDestination(state, cropKey, source);
}

function removeDestination(state: RemovalState, cropKey: string, { bedId, areaId }: SeedbedLine['sources'][number]) {
  const link = seedbedLinkKey({ bedId, areaId, cropKey });
  if (!state.links.has(link)) throw dataError('planning.removalChanged');
  state.removedLinks.add(link);
  addDestination(state.destinations, { bedId, areaId }, cropKey);
}

function addDestination(
  destinations: Destinations,
  { bedId, areaId }: Pick<SeedbedLink, 'bedId' | 'areaId'>,
  cropKey: string,
): void {
  const areas = destinations.get(bedId) ?? new Map<string, Set<string>>();
  const crops = areas.get(areaId) ?? new Set<string>();
  crops.add(cropKey);
  areas.set(areaId, crops);
  destinations.set(bedId, areas);
}

// Every destination must still hold its crop, or the draft changed since the work was planned.
function bedsAfterRemoval(document: GardenDocument, destinations: Destinations): Bed[] {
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
  if ([...targets.keys()].some((id) => !ids.has(id))) throw dataError('planning.removalChanged');
}

// An area left empty by a removed planting is deleted, unless it is mulched.
function areaAfterRemoval(bed: Bed, targets: ReadonlyMap<string, ReadonlySet<string>>, area: PlanArea): PlanArea[] {
  const crops = targets.get(area.id);
  if (!crops) return [area];
  if (area.kind !== 'rows') throw dataError('planning.removalChanged');
  const present = new Set(patternComponents(area.pattern).map((entry) => cropSelectionKey(entry.crop)));
  if ([...crops].some((crop) => !present.has(crop))) throw dataError('planning.removalChanged');
  const next = removeFromArea(area, crops, bed);
  return next.kind === 'unplanted' && !next.mulch.length ? [] : [next];
}

function removeFromArea(area: PatternRowArea, crops: ReadonlySet<string>, bed: Bed): PlanArea {
  const { pattern } = area;
  const components = patternComponents(pattern).filter((component) => !crops.has(cropSelectionKey(component.crop)));
  if (!components.length) return withoutPlants(area);
  // Only mixed rows can have both removed and retained crops.
  if (pattern.kind === 'single') return area;
  const [first] = components;
  let next: RowPattern;
  if (new Set(components.map((component) => cropSelectionKey(component.crop))).size === 1) {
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
  // The plants a draft takes out are named by their positions in the rows as they were.
  const { occupiedPlantPositions: occupied, removedPlantPositions: _removed, ...rest } = after;
  let planted: string[] | undefined;
  if (occupied) {
    const previous = new Map(plantPlaces(before, bed).map((point) => [point.positionId, point]));
    const current = new Map(plantPlaces(rest, bed).map((point) => [point.place, point.positionId]));
    planted = occupied.flatMap((position) => {
      const point = previous.get(position);
      const id = point && !removed.has(point.crop) ? current.get(point.place) : undefined;
      return id === undefined ? [] : [id];
    });
  }
  return { ...rest, ...(planted ? { occupiedPlantPositions: planted } : {}) };
}
