/*
 * The work a draft still needs: the review's proposals, with transplants in place of plantings fed
 * by the seedbed and the manual seedbed sowings, less what is already scheduled or done.
 * See docs/activities.md, "Schedule a draft".
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';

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
  proposals.push(...manualSowingProposals(garden));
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
  // The planner asks to fix an area it cannot lay out before its transplant is planned.
  return seedbedPlan.map((line) => ({ ...row, type: 'transplant', seedbedPlan: [line] }));
}

// Transplants onto planned positions: a crop with no free position left gets none.
function positionTransplants(
  review: ActivityReview,
  row: Suggestion,
  seedbedPlan: readonly SeedbedPlanLine[],
  layout: TransplantLayout,
): Suggestion[] {
  const { positions } = positionReservations(review, row);
  const unavailable = new Set([...positions, ...plantedPositions(layout, transplantArea(review.base, row))]);
  return seedbedPlan.flatMap((line) => {
    const cropKey = plantSelectionKey(line.plant);
    if (!positionsForCrop(layout.points, cropKey).some((position) => !unavailable.has(position))) return [];
    return [positionTransplant(row, line, cropKey)];
  });
}

function positionTransplant(row: Suggestion, line: SeedbedPlanLine, cropKey: string): Suggestion {
  return {
    ...row,
    type: 'transplant',
    transplantCropKey: cropKey,
    seedbedPlan: [line],
    changes: row.changes?.map((change) =>
      change.facet === 'crop' ? { ...change, facet: 'transplant-positions', cropKey } : change,
    ),
  };
}

// A sowing for each manual sowing of the draft's seedbed. Seeds for its transplants are sown from their cards.
function manualSowingProposals(garden: SavedGarden): Suggestion[] {
  return scopedSeedbed(garden, 'seedbed_sowing', {}).map((line) => ({ type: 'seedbed_sowing', seedbedPlan: [line] }));
}

// A proposal is dropped when planned work already makes its change, when a green manure cut in
// this version of the garden already covers its planting or mulch, or when a task covers its seedbed lines.
function stillNeeded(garden: SavedGarden, review: ActivityReview): (row: Suggestion) => boolean {
  const pendingWork = new Set(
    review.related.filter((row) => row.status === 'planned').flatMap((row) => (row.changes ?? []).map(workKey)),
  );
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
      !(seedbedPlan && review.related.some((task) => coversSeedbedPlan(task, { ...row, seedbedPlan }, garden.version)))
    );
  };
}

function changesPending(row: Suggestion, pendingWork: ReadonlySet<string>): boolean {
  return !!row.changes?.some((change) => change.facet !== 'transplant-positions' && pendingWork.has(workKey(change)));
}

// Whether a task planned, or done in this version of the garden, already covers the proposal's seedbed lines.
function coversSeedbedPlan(
  task: RelatedActivity,
  row: Suggestion & { readonly seedbedPlan: readonly SeedbedPlanLine[] },
  version: number,
): boolean {
  if (task.type !== row.type || !task.seedbedPlan) return false;
  const current = task.status === 'planned' || (task.status === 'completed' && task.sourceVersion === version);
  return (
    current &&
    !row.changes?.some((change) => change.facet === 'transplant-positions') &&
    seedbedKey(task.seedbedPlan) === seedbedKey(row.seedbedPlan)
  );
}
