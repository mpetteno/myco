/*
 * The work a draft still needs: the review's proposals, with transplants in place of plantings fed
 * by the seedbed and the manual seedbed sowings, less what is already scheduled or done. In an area with
 * several crops each is planted by work of its own, transplanted or sown in place. The areas of
 * a bed that need the same mulch get one mulch activity for all of them, or one for each layer when it is
 * laid a layer at a time; so do those that lose theirs, the areas that stay apart from those that go. The
 * plants that go from the areas of a bed are one activity too, and so is the ground of the areas a layout
 * prepares one by one. A bed used again gets a dressing for the areas that change crops and that no
 * preparation feeds.
 * See docs/activities.md, "Schedule a draft".
 */

import { areaCrops } from '@/domain/advice/groundHistory';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { areaKey, areaPlanFromBed } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';

import { removesPlants } from './activityOrder';
import {
  type ActivityReview,
  type ActivityProposal,
  scopedSeedbed,
  positionReservations,
  dressesGround,
  type ActivityChange,
  type RelatedActivity,
} from './activityProposals';
import { cropSowing } from './cropSowing';
import { cropTurns, usedPositions } from './cropTurns';
import { withLayersApart } from './mulchLayers';
import { fedCrops, preparedGround } from './preparationAmendments';
import { withSharedWork } from './sharedWork';
import { cropPositions, transplantArea } from './transplantPositions';
import type { TransplantArea } from './transplantPositions';

export function draftProposals(garden: SavedGarden, review: ActivityReview): ActivityProposal[] {
  const transplants = scopedSeedbed(garden, 'transplant', {});
  const proposals = review.proposals.flatMap((proposal) => plantingProposals(garden, review, transplants, proposal));
  proposals.push(...manualSowingProposals(garden));
  const needed = withLayersApart(garden, proposals).filter(stillNeeded(garden, review));
  return [...withSharedWork({ garden, base: review.base }, needed), ...dressingProposals(garden, review, needed)];
}

// One dressing for each bed with areas still to plant with other crops than those standing there. The
// preparation of an area feeds it already, and a dressing planned or done from this draft answers for its whole bed.
function dressingProposals(
  garden: SavedGarden,
  review: ActivityReview,
  needed: readonly ActivityProposal[],
): ActivityProposal[] {
  const work = review.related.filter((row) => row.status !== 'cancelled');
  const layouts = [...review.proposals, ...work].filter((activity) => activity.type === 'layout');
  const toPlant = new Set(
    [...needed, ...work.filter((row) => row.status === 'planned')]
      .filter(({ type }) => type === 'planting' || type === 'transplant')
      .map(areaKey),
  );
  const dressedBeds = new Set(
    work.filter((row) => dressesGround(row) || row.completedAmendments?.length).map((row) => row.bedId),
  );
  return garden.beds.flatMap((bed) => {
    if (dressedBeds.has(bed.id)) return [];
    const prepared = layouts.map((activity) => preparedGround(activity.changes, bed.id));
    if (prepared.some(({ newBed }) => newBed)) return [];
    const before = review.base.beds.find(({ id }) => id === bed.id);
    const standing = new Map(
      before && areaPlanFromBed(before).areas.map((area) => [area.id, cropKeys(areaCrops(area))]),
    );
    const dressedAreas = areaPlanFromBed(bed).areas.flatMap((area) => {
      const crops = cropKeys(fedCrops(area));
      const kept = crops.some((crop) => standing.get(area.id)?.includes(crop));
      const fed = prepared.some(({ areasChanged }) => areasChanged.has(area.id));
      return crops.length && toPlant.has(areaKey({ bedId: bed.id, areaId: area.id })) && !kept && !fed ? [area.id] : [];
    });
    return dressedAreas.length ? [{ type: 'care' as const, bedId: bed.id, dressedAreas }] : [];
  });
}

const cropKeys = (crops: readonly CropSnapshot[]) => crops.map((crop) => cropSelectionKey(crop));

// What a change does and where; of a mulch laid a layer at a time, also which layer.
const workKey = (change: ActivityChange, part: string | number = change.layer?.number ?? 'whole') =>
  JSON.stringify([
    change.facet === 'prepare-area' ? 'area' : change.facet,
    change.bed,
    change.area,
    change.cropKey,
    change.composter,
    part,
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

// A planting fed by the seedbed becomes a transplant, and one of several crops becomes one for each of them.
function plantingProposals(
  garden: SavedGarden,
  review: ActivityReview,
  transplants: readonly SeedbedLine[],
  proposal: ActivityProposal,
): ActivityProposal[] {
  if (proposal.type !== 'planting' || removesPlants(proposal) || !proposal.changes?.some((change) => change.after))
    return [proposal];
  const seedbedLines = transplants.filter((line) =>
    line.sources.some((source) => source.bedId === proposal.bedId && source.areaId === proposal.areaId),
  );
  const layout = transplantArea(garden, proposal);
  if (!seedbedLines.length && (!layout || layout.area.pattern.kind === 'single')) return [proposal];
  if (layout) return cropPlantings(review, proposal, seedbedLines, layout);
  // The planner asks to fix an area it cannot lay out before its transplant is planned.
  return seedbedLines.map((line) => ({ ...proposal, type: 'transplant', seedbedLines: [line] }));
}

// The work that plants each crop of an area at its positions: a transplant of one fed by the seedbed, a sowing
// in place of any other. A crop with no free position left gets none, and one transplanted in turns
// gets one for each turn left. Plants the last turn missed go in together, and so do those that fill the
// empty places of an area planted at once, whose plants stand without any turn of the draft.
function cropPlantings(
  review: ActivityReview,
  proposal: ActivityProposal,
  seedbedLines: readonly SeedbedLine[],
  layout: TransplantArea,
): ActivityProposal[] {
  const { positions } = positionReservations(review, proposal);
  const standing = usedPositions(layout, review, proposal);
  const unavailable = new Set([...positions, ...standing]);
  const lines = new Map(seedbedLines.map((line) => [cropSelectionKey(line.crop), line]));
  const crops = new Set(cropKeys(patternComponents(layout.area.pattern).map(({ crop }) => crop)));
  return [...crops].flatMap((cropKey) => {
    const free = cropPositions(layout, cropKey).filter((position) => !unavailable.has(position));
    if (!free.length) return [];
    const line = lines.get(cropKey);
    if (!line) return [cropSowing(proposal, cropKey, free)];
    const transplant = positionTransplant(proposal, line, cropKey);
    const turns = cropTurns(layout, cropKey, review, proposal);
    if (!turns?.left.length || (!turns.transplants.length && standing.length)) return [transplant];
    return turns.left.slice(0, free.length).map((number) => ({ ...transplant, turn: { number, of: turns.of } }));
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
    review.related
      .filter((row) => row.status === 'planned')
      .flatMap((row) => row.changes ?? [])
      .flatMap((change) => [workKey(change), ...(change.layer ? [workKey(change, 'some')] : [])]),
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
  // Work on the whole mulch stands in the way of each of its layers, and any layer in the way of the whole.
  // The planting of a whole area stands in the way of the sowing of each of its crops.
  return !!proposal.changes?.some(
    (change) =>
      change.facet !== 'transplant-positions' &&
      (pendingWork.has(workKey(change)) ||
        pendingWork.has(workKey(change, change.layer ? 'whole' : 'some')) ||
        (change.facet === 'crop-sowing' && pendingWork.has(workKey({ ...change, facet: 'crop', cropKey: undefined })))),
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
