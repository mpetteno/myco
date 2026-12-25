/*
 * The work a draft still needs: the review's proposals, with transplants in place of plantings fed
 * by the seedbed and the manual seedbed sowings, less what is already scheduled or done.
 * See docs/activities.md, "Schedule a draft".
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { areaKey } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';

import {
  type ActivityReview,
  type ActivityProposal,
  scopedSeedbed,
  positionReservations,
  type ActivityChange,
  type RelatedActivity,
} from './activityProposals';
import { plantedPositions, positionsForCrop, transplantArea } from './transplantPositions';
import type { TransplantArea } from './transplantPositions';

export function draftProposals(garden: SavedGarden, review: ActivityReview): ActivityProposal[] {
  const transplants = scopedSeedbed(garden, 'transplant', {});
  const proposals = review.proposals.flatMap((proposal) => transplantProposals(garden, review, transplants, proposal));
  proposals.push(...manualSowingProposals(garden));
  return proposals.filter(stillNeeded(garden, review));
}

const workKey = (change: ActivityChange) =>
  JSON.stringify([
    change.facet === 'prepare-area' ? 'area' : change.facet,
    change.bed,
    change.area,
    change.cropKey,
    change.composter,
  ]);

// A buffered sowing still covers the same transplant target if the catalogue rate later changes.
const seedbedKey = (lines: readonly SeedbedLine[]) =>
  JSON.stringify(
    // oxlint-disable-next-line typescript/require-array-sort-compare -- the order only has to be stable, so the default string order is enough
    lines
      .map((line) => [
        line.crop.id,
        line.crop.cultivarId,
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
  transplants: readonly SeedbedLine[],
  proposal: ActivityProposal,
): ActivityProposal[] {
  if (proposal.type !== 'planting' || !proposal.changes?.some((change) => change.after)) return [proposal];
  const seedbedLines = transplants.filter((line) =>
    line.sources.some((source) => source.bedId === proposal.bedId && source.areaId === proposal.areaId),
  );
  if (!seedbedLines.length) return [proposal];
  const layout = transplantArea(garden, proposal);
  if (layout) return positionTransplants(review, proposal, seedbedLines, layout);
  // The planner asks to fix an area it cannot lay out before its transplant is planned.
  return seedbedLines.map((line) => ({ ...proposal, type: 'transplant', seedbedLines: [line] }));
}

// Transplants onto planned positions: a crop with no free position left gets none.
function positionTransplants(
  review: ActivityReview,
  proposal: ActivityProposal,
  seedbedLines: readonly SeedbedLine[],
  layout: TransplantArea,
): ActivityProposal[] {
  const { positions } = positionReservations(review, proposal);
  const unavailable = new Set([...positions, ...plantedPositions(layout, transplantArea(review.base, proposal))]);
  return seedbedLines.flatMap((line) => {
    const cropKey = cropSelectionKey(line.crop);
    if (!positionsForCrop(layout.points, cropKey).some((position) => !unavailable.has(position))) return [];
    return [positionTransplant(proposal, line, cropKey)];
  });
}

function positionTransplant(proposal: ActivityProposal, line: SeedbedLine, cropKey: string): ActivityProposal {
  return {
    ...proposal,
    type: 'transplant',
    transplantCropKey: cropKey,
    seedbedLines: [line],
    changes: proposal.changes?.map((change) =>
      change.facet === 'crop' ? { ...change, facet: 'transplant-positions', cropKey } : change,
    ),
  };
}

// A sowing for each manual sowing of the draft's seedbed. Seeds for its transplants are sown from their cards.
function manualSowingProposals(garden: SavedGarden): ActivityProposal[] {
  return scopedSeedbed(garden, 'seedbed_sowing', {}).map((line) => ({ type: 'seedbed_sowing', seedbedLines: [line] }));
}

// A proposal is dropped when planned work already makes its change, when a green manure cut in
// this version of the garden already covers its planting or mulch, or when an activity covers its seedbed lines.
function stillNeeded(garden: SavedGarden, review: ActivityReview): (proposal: ActivityProposal) => boolean {
  const pendingWork = new Set(
    review.related.filter((row) => row.status === 'planned').flatMap((row) => (row.changes ?? []).map(workKey)),
  );
  const completedGreenManure = new Set(
    review.related
      .filter((row) => row.greenManureCut && row.status === 'completed' && row.sourceVersion === garden.version)
      .map(areaKey),
  );
  return (proposal) => {
    const seedbedLines = proposal.seedbedLines;
    return (
      !changesPending(proposal, pendingWork) &&
      !(['planting', 'mulch'].includes(proposal.type) && completedGreenManure.has(areaKey(proposal))) &&
      !(
        seedbedLines &&
        review.related.some((activity) => coversSeedbedLines(activity, { ...proposal, seedbedLines }, garden.version))
      )
    );
  };
}

function changesPending(proposal: ActivityProposal, pendingWork: ReadonlySet<string>): boolean {
  return !!proposal.changes?.some(
    (change) => change.facet !== 'transplant-positions' && pendingWork.has(workKey(change)),
  );
}

// Whether an activity planned, or done in this version of the garden, already covers the proposal's seedbed lines.
function coversSeedbedLines(
  activity: RelatedActivity,
  row: ActivityProposal & { readonly seedbedLines: readonly SeedbedLine[] },
  version: number,
): boolean {
  if (activity.type !== row.type || !activity.seedbedLines) return false;
  const current =
    activity.status === 'planned' || (activity.status === 'completed' && activity.sourceVersion === version);
  return (
    current &&
    !row.changes?.some((change) => change.facet === 'transplant-positions') &&
    seedbedKey(activity.seedbedLines) === seedbedKey(row.seedbedLines)
  );
}
