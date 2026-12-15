/*
 * Undoes the draft changes behind an activity: each returns to its value in the recorded garden,
 * so a bed the draft added is deleted and a moved one goes back. Seedbed links of the beds
 * touched are dropped when their crop is no longer in a row area.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';

import type { ActivityChange } from './draftActivityPlan';

export function undoDraftActivityChanges(
  document: GardenDocument,
  base: GardenDocument,
  changes: readonly ActivityChange[],
): GardenDocument {
  if (!changes.length) return document;
  const beds = new Map(document.beds.map((bed) => [bed.id, bed]));
  const checkSeedbedLinks = restoreBeds(beds, base, changes);
  const seedbed = document.seedbed;
  const validLinks = seedbed?.links.length ? rowCropLinks(beds, checkSeedbedLinks) : new Set<string>();
  return {
    ...document,
    beds: [...beds.values()],
    dimensions: changes.some((change) => change.facet === 'garden') ? base.dimensions : document.dimensions,
    ...(changes.some((change) => change.facet === 'composters') ? { composters: base.composters ?? [] } : {}),
    ...(seedbed
      ? {
          seedbed: {
            ...seedbed,
            links: seedbed.links.filter(
              (link) => !checkSeedbedLinks.has(link.bedId) || validLinks.has(seedbedLinkKey(link)),
            ),
          },
        }
      : {}),
  };
}

const bounds = ({ xCm, yCm, widthCm, lengthCm }: BedBounds) => ({ xCm, yCm, widthCm, lengthCm });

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

// Puts each bed the changes touch back as the recorded garden has it, in place in `beds`.
// Returns the beds whose seedbed links must be checked.
function restoreBeds(beds: Map<string, Bed>, base: GardenDocument, changes: readonly ActivityChange[]): Set<string> {
  const baseBeds = new Map(base.beds.map((bed) => [bed.id, bed]));
  const byBed = new Map<string, readonly ActivityChange[]>();
  const checkSeedbedLinks = new Set<string>();
  for (const change of changes) {
    if (change.bed) byBed.set(change.bed, [...(byBed.get(change.bed) ?? []), change]);
  }
  for (const [id, edits] of byBed) {
    const former = baseBeds.get(id);
    const movesBed = edits.some((change) => change.facet === 'bed');
    if (movesBed && !former) {
      beds.delete(id);
      checkSeedbedLinks.add(id);
      continue;
    }
    let bed = beds.get(id);
    if (movesBed && former) bed = bed ? { ...bed, ...bounds(former), name: former.name } : former;
    if (!bed) continue;
    const areaEdits = edits.filter((change) => change.area);
    if (areaEdits.length) {
      bed = restoreAreas(bed, former, areaEdits);
      checkSeedbedLinks.add(id);
    }
    beds.set(id, bed);
  }
  return checkSeedbedLinks;
}

// The seedbed link keys of every crop in the row areas of the beds.
function rowCropLinks(beds: ReadonlyMap<string, Bed>, ids: ReadonlySet<string>): Set<string> {
  const links = new Set<string>();
  for (const id of ids) {
    const bed = beds.get(id);
    for (const area of bed ? areaPlanFromBed(bed).areas : []) {
      if (area.kind !== 'rows') continue;
      for (const { plant } of patternComponents(area.pattern))
        links.add(seedbedLinkKey({ bedId: id, areaId: area.id, cropKey: plantSelectionKey(plant) }));
    }
  }
  return links;
}
