/*
 * Takes planned sowings and transplants out of a draft's beds and seedbed. A sowing removed on
 * its own leaves the crop in place, to be transplanted from elsewhere. Throws an error with a
 * message key when the draft no longer holds what is being removed.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { AREA_PLAN_FORMAT, areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea, PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewAreaPlan } from '@/domain/layout/patternGeometry';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import type { SeedbedPlanLine, SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey, seedbedRecommendation, MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import type { ManualSowing, SeedbedLink, SeedbedPlant } from '@/domain/seedbed/seedbed';
import { storageError } from '@/shared/errors/gardenErrors';

// Two positions closer than a hundredth of a millimetre are at the same place.
const PLACE_STEPS_PER_CM = 1000;

type Removal = {
  readonly activityType: SeedbedPlanType;
  readonly seedbedPlan: readonly SeedbedPlanLine[];
  readonly removeCrops?: boolean;
};

/** What the removal reads besides the draft: the sowings already saved, and the catalogue for seed counts. */
export type RemovalContext = {
  readonly savedSowings: readonly SeedbedPlanLine[];
  readonly references: ReferenceData | null;
};

// What a removal reads, and what it collects as it goes through the removed lines.
type Removing = {
  readonly references: ReferenceData | null;
  readonly links: ReadonlyMap<string, SeedbedLink>;
  readonly manual: ReadonlyMap<string, ManualSowing>;
  // Links whose sowing is saved, or removed on its own: their seeds do not go back to the manual sowings.
  readonly keptSowings: ReadonlySet<string>;
  readonly removedLinks: Set<string>;
  readonly removedManual: Set<string>;
  readonly transplantOnly: Set<string>;
  // Bed id → area id → crop keys to take out of that area.
  readonly destinations: Map<string, Map<string, Set<string>>>;
  readonly eligibleToDelete: Set<string>;
  readonly unassigned: Map<string, ManualSowing>;
};

export function removeDraftPlanting(
  document: GardenDocument,
  removals: readonly Removal[],
  { savedSowings, references }: RemovalContext,
): GardenDocument {
  const seedbed = document.seedbed;
  if (!seedbed) throw storageError('timeline.sowingRemovalChanged');
  const removing: Removing = {
    references,
    links: new Map(seedbed.links.map((link) => [seedbedLinkKey(link), link])),
    manual: new Map(seedbed.manual.map((entry) => [plantSelectionKey(entry.plant), entry])),
    keptSowings: new Set([
      ...sourceLinks(savedSowings),
      ...sourceLinks(removals.filter((row) => row.activityType === 'seedbed_sowing').flatMap((row) => row.seedbedPlan)),
    ]),
    removedLinks: new Set(),
    removedManual: new Set(),
    transplantOnly: new Set(),
    destinations: new Map(),
    eligibleToDelete: new Set(),
    unassigned: new Map(),
  };
  for (const removal of removals) for (const line of removal.seedbedPlan) removeLine(removing, removal, line);
  const manual = manualAfterRemoval(removing);
  const beds = bedsAfterRemoval(document, removing);
  return {
    ...document,
    beds,
    seedbed: {
      links: seedbed.links.flatMap((link) => {
        const key = seedbedLinkKey(link);
        if (removing.removedLinks.has(key)) return [];
        return [removing.transplantOnly.has(key) ? { ...link, transplantOnly: true as const } : link];
      }),
      manual: [...manual.values()],
    },
  };
}

// The seedbed link keys of the destinations of the lines.
function sourceLinks(lines: readonly SeedbedPlanLine[]): string[] {
  return lines.flatMap(({ plant, sources }) =>
    sources.map(({ bedId, areaId }) => seedbedLinkKey({ bedId, areaId, cropKey: plantSelectionKey(plant) })),
  );
}

function removeLine(removing: Removing, removal: Removal, { plant, buffer, sources }: SeedbedPlanLine): void {
  const cropKey = plantSelectionKey(plant);
  if (removal.activityType === 'seedbed_sowing' && buffer > 0) {
    if (removing.manual.get(cropKey)?.seeds !== buffer) throw storageError('timeline.sowingRemovalChanged');
    removing.removedManual.add(cropKey);
  }
  for (const source of sources) removeSource(removing, removal, { plant, cropKey, source });
}

// A sowing removed on its own keeps its destination for a transplant from elsewhere. A removed
// transplant gives the seeds of a sowing that stays back to the manual sowings.
function removeSource(
  removing: Removing,
  { activityType, removeCrops }: Removal,
  { plant, cropKey, source }: { plant: SeedbedPlant; cropKey: string; source: SeedbedPlanLine['sources'][number] },
): void {
  const { bedId, areaId, count } = source;
  const link = seedbedLinkKey({ bedId, areaId, cropKey });
  const previous = removing.links.get(link);
  if (!previous) throw storageError('timeline.sowingRemovalChanged');
  if (activityType === 'seedbed_sowing' && !removeCrops) {
    removing.transplantOnly.add(link);
    return;
  }
  if (activityType === 'transplant') {
    removing.eligibleToDelete.add(JSON.stringify([bedId, areaId]));
    if (!previous.transplantOnly && !removing.removedLinks.has(link) && !removing.keptSowings.has(link)) {
      const seeds =
        previous.sowCount ?? seedbedRecommendation(previous.sowTarget ?? count, plant, removing.references).count;
      removing.unassigned.set(cropKey, { plant, seeds: (removing.unassigned.get(cropKey)?.seeds ?? 0) + seeds });
    }
  }
  removing.removedLinks.add(link);
  const areas = removing.destinations.get(bedId) ?? new Map<string, Set<string>>();
  const crops = areas.get(areaId) ?? new Set<string>();
  crops.add(cropKey);
  areas.set(areaId, crops);
  removing.destinations.set(bedId, areas);
}

function manualAfterRemoval({ manual: before, removedManual, unassigned }: Removing): Map<string, ManualSowing> {
  const manual = new Map(before);
  for (const key of removedManual) manual.delete(key);
  for (const [key, moved] of unassigned) {
    const previous = manual.get(key);
    const seeds = (previous?.seeds ?? 0) + moved.seeds;
    if (seeds > MAX_MANUAL_SEEDS) throw storageError('seedbed.checkQuantities');
    manual.set(key, { plant: previous?.plant ?? moved.plant, seeds });
  }
  return manual;
}

// Every destination must still hold its crop, or the draft changed since the work was planned.
function bedsAfterRemoval(document: GardenDocument, removing: Removing): Bed[] {
  const { destinations } = removing;
  const beds = document.beds.map((bed) => {
    const targets = destinations.get(bed.id);
    if (!targets) return bed;
    const plan = bed.areaPlan ?? areaPlanFromBed(bed);
    const areas = plan.areas.flatMap((area) => areaAfterRemoval(removing, bed, targets, area));
    if (targets.size) throw storageError('timeline.sowingRemovalChanged');
    destinations.delete(bed.id);
    return { ...bed, areaPlan: { ...plan, areas } };
  });
  if (destinations.size) throw storageError('timeline.sowingRemovalChanged');
  return beds;
}

// An area left empty by a removed transplant is deleted, unless it is mulched.
function areaAfterRemoval(
  { eligibleToDelete }: Removing,
  bed: Bed,
  targets: Map<string, Set<string>>,
  area: PlanArea,
): PlanArea[] {
  const crops = targets.get(area.id);
  if (!crops) return [area];
  if (area.kind !== 'rows') throw storageError('timeline.sowingRemovalChanged');
  const present = new Set(patternComponents(area.pattern).map((entry) => plantSelectionKey(entry.plant)));
  if ([...crops].some((crop) => !present.has(crop))) throw storageError('timeline.sowingRemovalChanged');
  targets.delete(area.id);
  const next = removeFromArea(area, crops, bed);
  return next.kind === 'unplanted' && !next.mulch.length && eligibleToDelete.has(JSON.stringify([bed.id, area.id]))
    ? []
    : [next];
}

function removeFromArea(area: PatternRowArea, crops: ReadonlySet<string>, bed: Bed): PlanArea {
  const { pattern } = area;
  const entries = patternComponents(pattern).filter((entry) => !crops.has(plantSelectionKey(entry.plant)));
  if (!entries.length) {
    const { id, name, xCm, yCm, widthCm, lengthCm, mulch } = area;
    return { id, name, xCm, yCm, widthCm, lengthCm, mulch, kind: 'unplanted', purpose: 'crop', prepared: true };
  }
  // Only mixed rows can have both removed and retained crops.
  if (pattern.kind === 'single') return area;
  const [first] = entries;
  let next: RowPattern;
  if (new Set(entries.map((entry) => plantSelectionKey(entry.plant))).size === 1) {
    next = { kind: 'single', plant: first.plant, plantSpacingCm: first.plantSpacingCm };
  } else {
    next = { ...pattern, entries };
  }
  return keptPlanting(area, { ...area, pattern: next }, bed, crops);
}

// What a row keeps of its planting once crops leave it: the waiting marks of the crops it still
// holds, and each planted position of a kept crop under its id in the new pattern, when the new
// pattern has the same crop at the same place. A position's id holds its crop's index in the
// pattern, so it changes when a crop before it leaves.
function keptPlanting(
  before: PatternRowArea,
  after: PatternRowArea,
  bed: Bed,
  removed: ReadonlySet<string>,
): PatternRowArea {
  const { pendingTransplantCropKeys: pending, occupiedPlantPositions: occupied, ...rest } = after;
  const waiting = pending?.filter((cropKey) => !removed.has(cropKey));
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
  return {
    ...rest,
    ...(waiting?.length ? { pendingTransplantCropKeys: waiting } : {}),
    ...(planted ? { occupiedPlantPositions: planted } : {}),
  };
}

// Every position of a row's pattern, planted or not, with its crop, and its crop and place as one key.
function patternPoints(area: PatternRowArea, bed: Bed): { positionId: string; crop: string; place: string }[] {
  const { pendingTransplantCropKeys: _pending, occupiedPlantPositions: _occupied, ...template } = area;
  const preview = previewAreaPlan({ version: AREA_PLAN_FORMAT, respectAreaSpacing: false, areas: [template] }, bed);
  const at = (cm: number) => Math.round(cm * PLACE_STEPS_PER_CM) / PLACE_STEPS_PER_CM;
  return preview.points.map((point) => {
    const crop = plantSelectionKey(point.plant);
    return { positionId: point.positionId, crop, place: JSON.stringify([crop, at(point.xCm), at(point.yCm)]) };
  });
}
