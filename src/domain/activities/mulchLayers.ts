/*
 * A mulch of several layers laid on different days. Once its areas say so (`mulchByLayer`), the plan has
 * one activity for each layer still to lay, from the ground up, each laying its own on those under
 * it. The database cuts a change the same way when it schedules one (`private.mulch_layer_change`).
 * See docs/activities.md, "Mulch laid a layer at a time".
 */

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaKey, areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { AreaScope, PlanArea } from '@/domain/layout/areaPlan';
import { sameData } from '@/shared/types/sameData';

import type { ActivityChange, ActivityProposal, ActivityReview } from './activityProposals';

// The ways a mulch of several layers is laid: each layer on its day, or all of them at once.
const mulchStagings = ['byLayer', 'together'] as const;

/** How a mulch of several layers can be laid from now on: each layer on its day, or all of them at once. */
export type MulchStaging = (typeof mulchStagings)[number];

/** An area of a bed that a mulch leaves with layers. */
export type MulchedPlace = { readonly bedId: string; readonly areaId: string };

/** The layer an activity lays, counted from the ground, of how many; nothing for work that lays them all. */
export const mulchLayer = ({ changes }: Pick<ActivityProposal, 'changes'>): ActivityChange['layer'] =>
  changes?.[0]?.layer;

/** The proposals with a mulch for each layer still to lay, in the areas of the garden that are mulched a layer at a time. */
export function withLayersApart(garden: GardenDocument, proposals: readonly ActivityProposal[]): ActivityProposal[] {
  const byLayer = new Set(
    garden.beds.flatMap((bed) =>
      areaPlanFromBed(bed).areas.flatMap((area) =>
        area.mulchByLayer ? [areaKey({ bedId: bed.id, areaId: area.id })] : [],
      ),
    ),
  );
  return proposals.flatMap((proposal) => {
    const [change] = proposal.changes ?? [];
    if (proposal.type !== 'mulch' || !change || !byLayer.has(areaKey(proposal))) return [proposal];
    return layerChanges(change).map((layer) => ({ ...proposal, changes: [layer] }));
  });
}

/** The areas the changes of a mulch leave with layers; work that only takes the mulch away leaves none. */
export function mulchLaidPlaces(changes: readonly ActivityChange[]): MulchedPlace[] {
  return changes.flatMap(({ facet, bed, area, after }) =>
    facet === 'mulch' && bed && area && Array.isArray(after) && after.length > 0 ? [{ bedId: bed, areaId: area }] : [],
  );
}

/**
 * The other way a proposed mulch can be laid: a layer at a time when several are still to lay, or
 * all at once again while none of its layers is on the calendar. Nothing for other work.
 */
export function otherStaging(proposal: ActivityProposal, review: ActivityReview): MulchStaging | undefined {
  const changes = proposal.changes ?? [];
  if (proposal.type !== 'mulch' || !changes.length) return undefined;
  if (!mulchLayer(proposal)) return changes.some((change) => layerChanges(change).length > 1) ? 'byLayer' : undefined;
  const places = new Set(changes.map(placeOf));
  const mulches = (rows: readonly ActivityProposal[]) =>
    rows
      .flatMap((row) => (row.type === 'mulch' ? (row.changes ?? []) : []))
      .filter((change) => places.has(placeOf(change)));
  const scheduled = review.related.filter(({ status }) => status === 'planned');
  const several = mulches(review.proposals).every((change) => layerChanges(change).length > 1);
  return several && !mulches(scheduled).length ? 'together' : undefined;
}

/** Whether a layer has to wait for those under it, which the recorded garden does not have yet. */
export function waitsForLayers({ changes }: Pick<ActivityProposal, 'changes'>, base: GardenDocument): boolean {
  return !!changes?.some(({ layer, bed, area: id, after }) => {
    if (!layer) return false;
    const recorded = base.beds.find((other) => other.id === bed);
    const area = recorded && areaPlanFromBed(recorded).areas.find((other) => other.id === id);
    const under = layer.number - 1;
    return !sameData((area?.mulch ?? []).slice(0, under), layersOf(after).slice(0, under));
  });
}

/** The materials of the layer an activity lays, from its first area; nothing for work that lays them all. */
export function layerMaterial(garden: GardenDocument, activity: ActivityProposal): MulchType | undefined {
  const layer = mulchLayer(activity);
  const [change] = activity.changes ?? [];
  const bed = layer && garden.beds.find(({ id }) => id === change.bed);
  const area = bed && areaPlanFromBed(bed).areas.find(({ id }) => id === change.area);
  return layer && area?.mulch.at(layer.number - 1)?.material;
}

/** The document whose areas are mulched the given way. */
export function withMulchStaging<Document extends GardenDocument>(
  document: Document,
  places: readonly AreaScope[],
  staging: MulchStaging,
): Document {
  const staged = new Set(places.map(areaKey));
  const beds = document.beds.map((bed) => {
    if (!bed.areaPlan) return bed;
    const areas = bed.areaPlan.areas.map((area) =>
      staged.has(areaKey({ bedId: bed.id, areaId: area.id })) ? stagedArea(area, staging) : area,
    );
    return { ...bed, areaPlan: { ...bed.areaPlan, areas } };
  });
  return { ...document, beds };
}

/** The areas a mulch covers. */
export const mulchedPlaces = ({ changes }: Pick<ActivityProposal, 'changes'>): AreaScope[] =>
  (changes ?? []).flatMap(({ bed, area }) => (bed && area ? [{ bedId: bed, areaId: area }] : []));

function stagedArea(area: PlanArea, staging: MulchStaging): PlanArea {
  const { mulchByLayer: _byLayer, ...rest } = area;
  return staging === 'byLayer' ? { ...rest, mulchByLayer: true } : rest;
}

// A mulch change as one change for each layer to lay. The lowest takes the place of what the area
// has, and a change with a single layer in all, or none to lay, stays whole.
function layerChanges(change: ActivityChange): ActivityChange[] {
  const layers = layersOf(change.after);
  const laid = laidUnder(layers, layersOf(change.before));
  if (layers.length < 2 || laid === layers.length) return [change];
  return layers.slice(laid).map((_layer, index) => {
    const number = laid + index + 1;
    const before = index ? layers.slice(0, number - 1) : change.before;
    return { ...change, before, after: layers.slice(0, number), layer: { number, of: layers.length } };
  });
}

// How many layers, from the ground up, are already there as they are wanted.
function laidUnder(layers: readonly unknown[], present: readonly unknown[]): number {
  const first = layers.findIndex((layer, index) => !sameData(layer, present[index]));
  return first < 0 ? layers.length : first;
}

const placeOf = ({ bed, area }: ActivityChange): string =>
  areaKey({ bedId: bed ?? undefined, areaId: area ?? undefined });

const layersOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
