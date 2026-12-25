/*
 * Undoes the draft changes behind an activity: each returns to its value in the recorded garden,
 * so a bed or a composter the draft added is deleted and a moved one goes back. Seedbed links whose
 * crop is no longer in a row area are dropped.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import type { RectCm } from '@/domain/layout/geometry';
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

const bounds = ({ xCm, yCm, widthCm, lengthCm }: RectCm) => ({ xCm, yCm, widthCm, lengthCm });

function restoreCrop(area: PlanArea, previous?: PlanArea): PlanArea {
  const common = { id: area.id, name: area.name, ...bounds(area), mulch: area.mulch };
  if (!previous || previous.kind === 'unplanted')
    return { ...common, kind: 'unplanted', purpose: 'crop', prepared: true };
  const { id, name, xCm, yCm, widthCm, lengthCm, mulch, ...crop } = previous;
  return { ...common, ...crop };
}

function restoreAreas(bed: Bed, previous: Bed | undefined, changes: readonly ActivityChange[]): Bed {
  const plan = areaPlanFromBed(bed);
  const areas = new Map<string, PlanArea>(plan.areas.map((area) => [area.id, area]));
  const baseAreas = new Map(previous ? areaPlanFromBed(previous).areas.map((area) => [area.id, area]) : []);
  for (const { facet, area: id, before, after } of changes) {
    if (!id) continue;
    const former = baseAreas.get(id);
    const current = areas.get(id);
    if (facet === 'area' || facet === 'prepare-area') {
      if (!former) areas.delete(id);
      else if (current) areas.set(id, { ...current, ...bounds(former) });
      else if (after === null) areas.set(id, former);
    } else if (current && facet === 'crop') {
      areas.set(id, restoreCrop(current, before === null ? undefined : former));
    } else if (current && facet === 'mulch') {
      areas.set(id, { ...current, mulch: former?.mulch ?? [] });
    }
  }
  return { ...bed, areaPlan: { ...plan, areas: [...areas.values()] } };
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
