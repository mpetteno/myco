/*
 * The work a draft still needs: the review's proposals, with transplants in place of plantings fed
 * by the seedbed and the sowings they need, less what is already scheduled or done.
 * See docs/activities.md, "Schedule a draft".
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';

import {
  type ActivityReview,
  type Suggestion,
  scopedSeedbed,
  positionReservations,
  type ActivityChange,
  type RelatedActivity,
} from './draftActivityPlan';
import { plantedPositions, positionsForCrop, transplantArea } from './transplantPositions';

type TransplantLayout = NonNullable<ReturnType<typeof transplantArea>>;

export function activitySuggestions(garden: SavedGarden, review: ActivityReview): Suggestion[] {
  const transplants = scopedSeedbed(garden, 'transplant', {});
  const proposals = review.proposals.flatMap((row) => transplantProposals(garden, review, transplants, row));
  proposals.push(...seedbedSowingProposals(garden, review, proposals));
  return proposals.filter(stillNeeded(garden, review));
}

const workKey = (change: ActivityChange) =>
  JSON.stringify([change.facet === 'prepare-area' ? 'area' : change.facet, change.bed, change.area, change.cropKey]);

// A buffered sowing still covers the same transplant target if the catalogue rate later changes.
const seedbedKey = (lines: readonly SeedbedPlanLine[]) =>
  JSON.stringify(
    // oxlint-disable-next-line typescript/require-array-sort-compare -- the order only has to be stable, so the default string order is enough
    lines
      .map((line) => [
        line.plant.id,
        line.plant.cultivarId,
        line.buffer,
        // oxlint-disable-next-line typescript/require-array-sort-compare -- the order only has to be stable, so the default string order is enough
        line.sources.map((source) => [source.bedId, source.areaId, source.transplantTarget ?? source.count]).sort(),
      ])
      .sort(),
  );

function coversSowingAfterUnlink(
  proposed: readonly SeedbedPlanLine[],
  saved: readonly SeedbedPlanLine[],
  links: ReadonlySet<string>,
) {
  return proposed.every(({ plant, sources, buffer }) => {
    const cropKey = plantSelectionKey(plant);
    return saved.some(
      (line) =>
        plantSelectionKey(line.plant) === cropKey &&
        line.buffer === buffer &&
        line.sources.some(({ bedId, areaId }) => !links.has(seedbedLinkKey({ bedId, areaId, cropKey }))) &&
        sources.every((source) =>
          line.sources.some(
            (savedSource) =>
              savedSource.bedId === source.bedId &&
              savedSource.areaId === source.areaId &&
              (savedSource.transplantTarget ?? savedSource.count) >= source.count,
          ),
        ),
    );
  });
}

// A planting fed by the seedbed becomes a transplant, one per crop when the area holds several.
function transplantProposals(
  garden: SavedGarden,
  review: ActivityReview,
  transplants: readonly SeedbedPlanLine[],
  row: Suggestion,
): Suggestion[] {
  if (row.type !== 'planting' || !row.changes?.some((change) => change.after)) return [row];
  const seedbedPlan = transplants.filter((line) =>
    line.sources.some((source) => source.bedId === row.bedId && source.areaId === row.areaId),
  );
  if (!seedbedPlan.length) return [row];
  const layout = transplantArea(garden, row);
  if (layout) return positionTransplants(review, row, seedbedPlan, layout);
  return cropTransplants(row, seedbedPlan);
}

// Transplants onto planned positions: a crop with no free position left gets none.
function positionTransplants(
  review: ActivityReview,
  row: Suggestion,
  seedbedPlan: readonly SeedbedPlanLine[],
  layout: TransplantLayout,
): Suggestion[] {
  const { positions, legacy } = positionReservations(review, row);
  if (legacy) return [];
  const unavailable = new Set([...positions, ...plantedPositions(layout, transplantArea(review.base, row))]);
  return seedbedPlan.flatMap((line) => {
    const cropKey = plantSelectionKey(line.plant);
    if (!positionsForCrop(layout.points, cropKey).some((position) => !unavailable.has(position))) return [];
    return [cropTransplant(row, line, cropKey, 'transplant-positions')];
  });
}

// One transplant for a single crop; otherwise one per crop still waiting for its transplant.
function cropTransplants(row: Suggestion, seedbedPlan: readonly SeedbedPlanLine[]): Suggestion[] {
  const change = row.changes?.find((change) => change.facet === 'crop');
  const pending = (change?.before as { pendingTransplantCropKeys?: readonly string[] } | null)
    ?.pendingTransplantCropKeys;
  const pattern = (change?.after as { pattern?: RowPattern } | null)?.pattern;
  const mixed = pattern && new Set(patternComponents(pattern).map(({ plant }) => plantSelectionKey(plant))).size > 1;
  if (seedbedPlan.length === 1 && !pending && !mixed) return [{ ...row, type: 'transplant', seedbedPlan }];
  return seedbedPlan.flatMap((line) => {
    const cropKey = plantSelectionKey(line.plant);
    if (pending && !pending.includes(cropKey)) return [];
    return [cropTransplant(row, line, cropKey, 'transplant-crop')];
  });
}

function cropTransplant(row: Suggestion, line: SeedbedPlanLine, cropKey: string, facet: string): Suggestion {
  return {
    ...row,
    type: 'transplant',
    transplantCropKey: cropKey,
    seedbedPlan: [line],
    changes: row.changes?.map((change) => (change.facet === 'crop' ? { ...change, facet, cropKey } : change)),
  };
}

// The sowings the seedbed needs for destinations whose crop changes or whose sowing the planner
// manages, less destinations a saved sowing already covers.
function seedbedSowingProposals(
  garden: SavedGarden,
  review: ActivityReview,
  proposals: readonly Suggestion[],
): Suggestion[] {
  const changing = changingDestinations(review, proposals);
  const partiallyPlanted = partiallyPlantedAreas(review);
  const managed = garden.seedbed?.links.filter((link) => link.sowingManagedInPlanner && !link.transplantOnly) ?? [];
  const managedSowings = new Set(managed.map(seedbedLinkKey));
  const managedCrops = new Set(managed.map((link) => link.cropKey));
  const savedDestinations = savedSowingDestinations(review);
  const sowings: Suggestion[] = [];
  for (const line of scopedSeedbed(garden, 'seedbed_sowing', {})) {
    const cropKey = plantSelectionKey(line.plant);
    const destinations = line.sources.filter((source) => {
      const scope = JSON.stringify([source.bedId, source.areaId]);
      return (
        (partiallyPlanted.get(scope)?.has(cropKey) ?? true) &&
        (changing.has(scope) || managedSowings.has(seedbedLinkKey({ ...source, cropKey })))
      );
    });
    const sources = managedCrops.has(cropKey)
      ? destinations.filter((source) => !savedDestinations.has(seedbedLinkKey({ ...source, cropKey })))
      : destinations;
    if (destinations.length && !sources.length) continue;
    const planned = line.buffer + sources.reduce((sum, source) => sum + source.count, 0);
    if (planned) sowings.push({ type: 'seedbed_sowing', seedbedPlan: [{ ...line, planned, sources }] });
  }
  return sowings;
}

// The areas, as [bed, area] keys, that a transplant proposed or planned from the seedbed changes.
function changingDestinations(review: ActivityReview, proposals: readonly Suggestion[]): Set<string> {
  return new Set(
    [
      ...proposals.filter((row) => row.type === 'transplant'),
      ...review.related.filter(
        (row) =>
          row.status === 'planned' && row.changes?.some((change) => change.transplantBatch?.source === 'seedbed'),
      ),
    ].map((row) => JSON.stringify([row.bedId, row.areaId])),
  );
}

// The crops still waiting for their transplant, by [bed, area] key.
function partiallyPlantedAreas(review: ActivityReview): Map<string, Set<string>> {
  return new Map(
    review.proposals.flatMap((proposal) =>
      (proposal.changes ?? []).flatMap((change) => {
        const pending = (change.before as { pendingTransplantCropKeys?: readonly string[] } | null)
          ?.pendingTransplantCropKeys;
        return change.facet === 'crop' && pending
          ? [[JSON.stringify([change.bed, change.area]), new Set(pending)] as const]
          : [];
      }),
    ),
  );
}

// The seedbed link keys that a planned or completed sowing already feeds.
function savedSowingDestinations(review: ActivityReview): Set<string> {
  const savedSowings = review.related.filter(
    (row) => row.type === 'seedbed_sowing' && (row.status === 'planned' || row.status === 'completed'),
  );
  return new Set(
    savedSowings.flatMap((row) =>
      (row.seedbedPlan ?? []).flatMap(({ plant, sources }) =>
        sources.map((source) => seedbedLinkKey({ ...source, cropKey: plantSelectionKey(plant) })),
      ),
    ),
  );
}

// A proposal is dropped when planned work already makes its change, when a green manure cut in
// this version of the garden already covers its planting or mulch, or when a task covers its seedbed lines.
function stillNeeded(garden: SavedGarden, review: ActivityReview): (row: Suggestion) => boolean {
  const pendingWork = new Set(
    review.related.filter((row) => row.status === 'planned').flatMap((row) => (row.changes ?? []).map(workKey)),
  );
  const links = new Set(garden.seedbed?.links.map(seedbedLinkKey));
  const completedGreenManure = new Set(
    review.related
      .filter((row) => row.greenManureCut && row.status === 'completed' && row.sourceVersion === garden.version)
      .map((row) => JSON.stringify([row.bedId, row.areaId])),
  );
  return (row) => {
    const seedbedPlan = row.seedbedPlan;
    return (
      !changesPending(row, pendingWork) &&
      !(
        ['planting', 'mulch'].includes(row.type) && completedGreenManure.has(JSON.stringify([row.bedId, row.areaId]))
      ) &&
      !(
        seedbedPlan &&
        review.related.some((task) => coversSeedbedPlan(task, { ...row, seedbedPlan }, garden.version, links))
      )
    );
  };
}

function changesPending(row: Suggestion, pendingWork: ReadonlySet<string>): boolean {
  return !!row.changes?.some(
    (change) =>
      change.facet !== 'transplant-positions' &&
      (pendingWork.has(workKey(change)) ||
        (change.facet === 'transplant-crop' &&
          pendingWork.has(workKey({ ...change, facet: 'crop', cropKey: undefined })))),
  );
}

// Whether a task planned, or done in this version of the garden, already covers the proposal's seedbed lines.
function coversSeedbedPlan(
  task: RelatedActivity,
  row: Suggestion & { readonly seedbedPlan: readonly SeedbedPlanLine[] },
  version: number,
  links: ReadonlySet<string>,
): boolean {
  if (task.type !== row.type || !task.seedbedPlan) return false;
  const current = task.status === 'planned' || (task.status === 'completed' && task.sourceVersion === version);
  if (
    current &&
    !row.changes?.some((change) => change.facet === 'transplant-positions') &&
    seedbedKey(task.seedbedPlan) === seedbedKey(row.seedbedPlan)
  )
    return true;
  return (
    row.type === 'seedbed_sowing' &&
    task.status === 'planned' &&
    coversSowingAfterUnlink(row.seedbedPlan, task.seedbedPlan, links)
  );
}
