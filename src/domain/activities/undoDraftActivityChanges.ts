/*
 * Undoes the draft changes behind an activity: each returns to its value in the recorded garden,
 * so a bed or a composter the draft added is deleted and a moved one goes back. An area the draft
 * took away comes back as it is recorded, and what the draft put in its place makes room: a new area
 * goes, and one of the recorded garden returns to where it was. Plants the draft took out of an area
 * stand in it again. What comes back from the recorded garden comes without the marks of its spent
 * plants, which a draft does not hold. Seedbed links whose crop is no longer in a row area are dropped.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { bedInPlace } from '@/domain/layout/areaOrder';
import { areaPlanFromBed, withoutPlants } from '@/domain/layout/areaPlan';
import type { AreaScope, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import { overlaps } from '@/domain/layout/geometry';
import type { RectCm } from '@/domain/layout/geometry';
import { unmarked, withRemovedPlants } from '@/domain/layout/spentPlants';
import { withoutStaleLinks } from '@/domain/seedbed/seedbed';

import type { ActivityChange } from './activityProposals';

export function undoDraftActivityChanges(
  document: GardenDocument,
  base: GardenDocument,
  changes: readonly ActivityChange[],
): GardenDocument {
  if (!changes.length) return document;
  const composters = restoredComposters(document.composters, base, changes);
  return withoutStaleLinks({
    ...document,
    ...(composters && { composters }),
    beds: restoredBeds(document.beds, base, changes),
    dimensions: changes.some((change) => change.facet === 'garden') ? base.dimensions : document.dimensions,
  });
}

/**
 * The areas of the draft that undoing the changes takes out to put recorded ones back in their place,
 * such as an area planted again.
 */
export function replacingAreas(
  document: GardenDocument,
  base: GardenDocument,
  changes: readonly ActivityChange[],
): AreaScope[] {
  const areaOf = ({ beds }: GardenDocument, { bed, area }: ActivityChange) =>
    beds.find(({ id }) => id === bed)?.areaPlan?.areas.find(({ id }) => id === area);
  const moved = changes.filter(({ facet }) => facet === 'area');
  const back = changes.flatMap((change) => {
    const gone = change.leaves ? !areaOf(document, change) : change.facet === 'area' && change.after === null;
    const area = gone && areaOf(base, change);
    return area ? [{ bed: change.bed, area }] : [];
  });
  const inTheWay = (bed: string | null, added: PlanArea) =>
    back.some((returning) => returning.bed === bed && overlaps(returning.area, added));
  const replaced = moved.flatMap((change) => {
    const added = change.before === null && areaOf(document, change);
    return added && inTheWay(change.bed, added) ? [{ bedId: change.bed ?? undefined, areaId: added.id }] : [];
  });
  // What took the place of an area that left with its plants or its mulch is other work's, so it is looked for in the bed.
  const cleared = new Set(changes.flatMap(({ leaves, bed }) => (leaves && bed ? [bed] : [])));
  const others = document.beds.flatMap((bed) => {
    const recorded = new Set(base.beds.find(({ id }) => id === bed.id)?.areaPlan?.areas.map(({ id }) => id));
    return cleared.has(bed.id)
      ? areaPlanFromBed(bed)
          .areas.filter((area) => !recorded.has(area.id) && inTheWay(bed.id, area))
          .map((area) => ({ bedId: bed.id, areaId: area.id }))
      : [];
  });
  return [...replaced, ...others];
}

// The layers of a mulch from the top, so that taking one out leaves the places of those under it.
const byLastLayer = (changes: readonly ActivityChange[]): ActivityChange[] =>
  [...changes].sort((a, b) => (b.layer?.number ?? 0) - (a.layer?.number ?? 0));

const bounds = ({ xCm, yCm, widthCm, lengthCm }: RectCm) => ({ xCm, yCm, widthCm, lengthCm });

function restoreCrop(area: PlanArea, previous?: PlanArea): PlanArea {
  const bare = withoutPlants(area);
  if (!previous || previous.kind === 'unplanted') return bare;
  const { id, name, xCm, yCm, widthCm, lengthCm, mulch, mulchByLayer, ...crop } = unmarked(previous);
  const { kind: _kind, purpose: _purpose, prepared: _prepared, ...place } = bare;
  return { ...place, ...crop };
}

// The mulch as the recorded garden has it, or, of a mulch laid a layer at a time, without that layer
// while others are still to lay.
function restoredMulch(mulch: PlanArea['mulch'], former: PlanArea['mulch'], { layer }: ActivityChange) {
  if (!layer) return former;
  const left = mulch.filter((_layer, index) => index !== layer.number - 1);
  const recorded = new Set(former.map(({ id }) => id));
  return left.some(({ id }) => !recorded.has(id)) ? left : former;
}

function restoreAreas(bed: Bed, previous: Bed | undefined, changes: readonly ActivityChange[]): Bed {
  const plan = areaPlanFromBed(bed);
  const areas = new Map<string, PlanArea>(plan.areas.map((area) => [area.id, area]));
  const baseAreas = new Map(previous ? areaPlanFromBed(previous).areas.map((area) => [area.id, unmarked(area)]) : []);
  for (const change of byLastLayer(changes)) {
    const { facet, area: id, before, after } = change;
    if (!id) continue;
    const former = baseAreas.get(id);
    const current = areas.get(id);
    if (facet === 'area' || facet === 'prepare-area') {
      if (!former) areas.delete(id);
      else if (current) areas.set(id, { ...current, ...bounds(former) });
      else if (after === null) areas.set(id, former);
    } else if (current && facet === 'crop') {
      areas.set(id, restoreCrop(current, before === null ? undefined : former));
    } else if (current && facet === 'plant-removal') {
      areas.set(id, withRemovedPlants(current));
    } else if (current && facet === 'mulch') {
      areas.set(id, { ...current, mulch: restoredMulch(current.mulch, former?.mulch ?? [], change) });
    } else if (former && change.leaves) {
      giveBack(areas, former, baseAreas);
    }
  }
  return bedInPlace({ ...bed, areaPlan: { ...plan, areas: [...areas.values()] } });
}

// Puts back an area that left with its plants or its mulch. What stands in its place makes room: an
// area of the recorded garden returns to where it is recorded, and one the draft added goes.
function giveBack(areas: Map<string, PlanArea>, former: PlanArea, baseAreas: ReadonlyMap<string, PlanArea>): void {
  for (const area of [...areas.values()].filter((other) => overlaps(other, former))) {
    const recorded = baseAreas.get(area.id);
    if (recorded) areas.set(area.id, { ...area, ...bounds(recorded) });
    else areas.delete(area.id);
  }
  areas.set(former.id, former);
}

// The composters with each one the changes touch put back as the recorded garden has it, or deleted
// when that garden has none.
function restoredComposters(
  current: GardenDocument['composters'],
  base: GardenDocument,
  changes: readonly ActivityChange[],
): GardenDocument['composters'] {
  const touched = changes.flatMap((change) => (change.composter ? [change.composter] : []));
  if (!touched.length) return current;
  const composters = new Map<string, Composter>((current ?? []).map((composter) => [composter.id, composter]));
  for (const id of touched) {
    const former = base.composters?.find((composter) => composter.id === id);
    if (former) composters.set(id, former);
    else composters.delete(id);
  }
  return [...composters.values()];
}

// The beds with each one the changes touch put back as the recorded garden has it: in its place,
// or last when it comes back after being deleted.
function restoredBeds(current: readonly Bed[], base: GardenDocument, changes: readonly ActivityChange[]): Bed[] {
  const beds = new Map(current.map((bed) => [bed.id, bed]));
  const baseBeds = new Map(base.beds.map((bed) => [bed.id, bed]));
  const byBed = new Map<string, readonly ActivityChange[]>();
  for (const change of changes) {
    if (change.bed) byBed.set(change.bed, [...(byBed.get(change.bed) ?? []), change]);
  }
  for (const [id, edits] of byBed) {
    const former = baseBeds.get(id);
    const movesBed = edits.some((change) => change.facet === 'bed');
    if (movesBed && !former) {
      beds.delete(id);
      continue;
    }
    let bed = beds.get(id);
    if (movesBed && former) bed = bed ? { ...bed, ...bounds(former), name: former.name } : former;
    if (!bed) continue;
    const areaEdits = edits.filter((change) => change.area);
    if (areaEdits.length) bed = restoreAreas(bed, former, areaEdits);
    beds.set(id, bed);
  }
  return [...beds.values()];
}
